import fs from 'node:fs';
import Database from 'better-sqlite3';
import { Kysely, SqliteDialect, sql } from 'kysely';
import pgvector from 'pgvector';
import {
  createDatabase,
  type DatabaseContext,
  type DatabaseSchema,
  DEFAULT_KNOWLEDGE_CONFIG,
  DEFAULT_SSRF_POLICY,
  getSetting,
  type KnowledgeConfig,
  type SsrfPolicy,
} from '../db/index.js';
import { tryDecryptSecret } from '../lib/crypto.js';
import { generateEmbeddings } from '../lib/providers.js';

export interface MigrateOptions {
  sqlitePath: string;
  postgresUrl: string;
  postgresSsl?: boolean;
  dryRun: boolean;
  encryptionKey?: string;
  targetCtxOverride?: DatabaseContext;
}

export const ORDERED_TABLES = [
  'users',
  'sessions',
  'email_verification_tokens',
  'app_settings',
  'connections',
  'models_metadata',
  'knowledge_bases',
  'knowledge_files',
  'knowledge_chunks',
  'model_knowledge_bases',
  'branding_assets',
  'homepage_assets',
  'site_branding_config',
  'chats',
  'chat_shares',
  'skills',
  'messages',
  'message_skills',
  'prompts',
  'user_avatars',
  'voice_usage',
  'oauth_providers',
  'oauth_identities',
  'usage_events',
  'user_usage_overrides',
] as const;

export async function migrateSqliteToPostgres(opts: MigrateOptions): Promise<{
  counts: Record<string, number>;
  dryRun: boolean;
  ftsBackfilled: number;
  embeddingsBackfilled: number;
}> {
  if (!fs.existsSync(opts.sqlitePath)) {
    throw new Error(`SQLite database file not found at ${opts.sqlitePath}`);
  }

  const rawSqlite = new Database(opts.sqlitePath, { readonly: true });
  const sqliteDb = new Kysely<DatabaseSchema>({
    dialect: new SqliteDialect({ database: rawSqlite }),
  });

  const existingTablesRows = rawSqlite
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all() as Array<{ name: string }>;
  const existingTables = new Set(existingTablesRows.map((r) => r.name));

  const pgCtx =
    opts.targetCtxOverride ??
    (opts.dryRun
      ? null
      : await createDatabase({
          databaseUrl: opts.postgresUrl,
          databaseSsl: opts.postgresSsl,
        }));

  const counts: Record<string, number> = {};

  try {
    for (const table of ORDERED_TABLES) {
      if (!existingTables.has(table)) {
        counts[table] = 0;
        continue;
      }
      const rows = await sqliteDb.selectFrom(table).selectAll().execute();
      counts[table] = rows.length;
    }

    if (opts.dryRun || !pgCtx) {
      return { counts, dryRun: true, ftsBackfilled: 0, embeddingsBackfilled: 0 };
    }

    let ftsBackfilled = 0;
    await pgCtx.db.transaction().execute(async (trx) => {
      for (const table of ORDERED_TABLES) {
        if (!existingTables.has(table)) continue;
        const rows = await sqliteDb.selectFrom(table).selectAll().execute();
        if (rows.length === 0) continue;

        for (const row of rows) {
          const record = { ...(row as Record<string, unknown>) };
          if (table === 'messages' && !('sources_json' in record)) {
            record.sources_json = '[]';
          }
          await trx
            .insertInto(table)
            .values(record as never)
            .onConflict((oc) => oc.doNothing())
            .execute();
        }
      }

      if (pgCtx.dialect === 'postgres') {
        const res = await sql`
          UPDATE knowledge_chunks
          SET content_tsv = to_tsvector('english', coalesce(content, ''))
          WHERE content_tsv IS NULL
        `.execute(trx);
        ftsBackfilled = Number(res.numAffectedRows ?? 0);
      }
    });

    let embeddingsBackfilled = 0;
    if (pgCtx.dialect === 'postgres' && pgCtx.hasVector) {
      const kbConfig = await getSetting<KnowledgeConfig>(
        pgCtx.db,
        'knowledge_config',
        DEFAULT_KNOWLEDGE_CONFIG
      );
      if (kbConfig.embeddingConnectionId && kbConfig.embeddingModelId) {
        const embConn = await pgCtx.db
          .selectFrom('connections')
          .selectAll()
          .where('id', '=', kbConfig.embeddingConnectionId)
          .where('is_enabled', '=', 1)
          .executeTakeFirst();
        if (embConn) {
          const ssrfPolicy = await getSetting<SsrfPolicy>(
            pgCtx.db,
            'ssrf_policy',
            DEFAULT_SSRF_POLICY
          );
          const encKey = opts.encryptionKey ?? process.env.ENCRYPTION_KEY?.trim() ?? '';
          const decrypted = encKey
            ? tryDecryptSecret(embConn.encrypted_api_key, encKey)
            : { ok: true as const, value: null };
          if (decrypted.ok) {
            const missingChunks = await sql<{ id: string; content: string }>`
              SELECT kc.id, kc.content
              FROM knowledge_chunks kc
              LEFT JOIN knowledge_chunk_embeddings kce ON kce.chunk_id = kc.id
              WHERE kce.chunk_id IS NULL
            `.execute(pgCtx.db);

            if (missingChunks.rows.length > 0) {
              const vectors = await generateEmbeddings({
                connection: embConn,
                apiKey: decrypted.value,
                ssrfPolicy,
                modelId: kbConfig.embeddingModelId,
                inputs: missingChunks.rows.map((r) => r.content),
              });
              await pgCtx.db.transaction().execute(async (trx) => {
                for (let i = 0; i < missingChunks.rows.length; i++) {
                  const vec = vectors[i];
                  if (!vec) continue;
                  const vecLiteral = pgvector.toSql(vec);
                  await sql`
                    INSERT INTO knowledge_chunk_embeddings (chunk_id, model_id, embedding)
                    VALUES (${missingChunks.rows[i]!.id}, ${kbConfig.embeddingModelId}, ${vecLiteral}::vector)
                    ON CONFLICT (chunk_id) DO UPDATE SET model_id = excluded.model_id, embedding = excluded.embedding
                  `.execute(trx);
                  embeddingsBackfilled++;
                }
              });
            }
          }
        }
      }
    }

    return { counts, dryRun: false, ftsBackfilled, embeddingsBackfilled };
  } finally {
    await sqliteDb.destroy();
    if (!opts.targetCtxOverride && pgCtx) {
      await pgCtx.close();
    }
  }
}

async function runCli() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run') || !args.includes('--apply');
  const sqliteArgIdx = args.indexOf('--sqlite');
  const sqlitePath =
    (sqliteArgIdx >= 0 ? args[sqliteArgIdx + 1] : undefined) ??
    process.env.DATABASE_PATH ??
    './data/volq.db';
  const postgresUrl = process.env.DATABASE_URL?.trim() ?? '';

  if (!postgresUrl) {
    console.error('Error: DATABASE_URL environment variable must be set to target PostgreSQL.');
    process.exit(1);
  }

  console.log(
    `VOLQ AI SQLite -> PostgreSQL migration (${dryRun ? 'DRY RUN (pass --apply to write)' : 'APPLY'})`
  );
  console.log(`Source SQLite (read-only): ${sqlitePath}`);

  const result = await migrateSqliteToPostgres({
    sqlitePath,
    postgresUrl,
    postgresSsl: process.env.DATABASE_SSL === 'true',
    dryRun,
  });

  for (const [table, count] of Object.entries(result.counts)) {
    console.log(`  ${table}: ${count} row(s)`);
  }

  console.log(
    result.dryRun
      ? 'Dry run complete. Re-run with --apply to copy rows into PostgreSQL.'
      : 'Migration complete. Source SQLite database was left unmodified.'
  );
}

const isEntrypoint =
  process.argv[1]?.endsWith('migrate-sqlite-to-postgres.ts') ||
  process.argv[1]?.endsWith('migrate-sqlite-to-postgres.js');

if (isEntrypoint) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
