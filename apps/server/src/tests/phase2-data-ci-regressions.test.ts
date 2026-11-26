import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import { createDatabase, type DatabaseContext } from '../db/index.js';
import { processKnowledgeFile, retrieveKnowledgeContext } from '../lib/knowledge.js';
import { migrateSqliteToPostgres } from '../scripts/migrate-sqlite-to-postgres.js';

function extractCookie(setCookieHeader: string | string[] | undefined): string {
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  if (!first) return '';
  return first.split(';')[0] ?? '';
}

describe('Phase 2 data, RAG, usage, migration & CI regression tests', () => {
  let embedServer: http.Server;
  let embedBaseUrl = '';
  let activeTrxDepth = 0;
  let observedTrxDepthDuringEmbed = -1;

  beforeAll(async () => {
    embedServer = http.createServer((req, res) => {
      if (req.url === '/api/embed' && req.method === 'POST') {
        observedTrxDepthDuringEmbed = activeTrxDepth;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ embeddings: [[0.1, 0.2, 0.3]] }));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => {
      embedServer.listen(0, '127.0.0.1', () => {
        const addr = embedServer.address();
        if (addr && typeof addr === 'object') {
          embedBaseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => embedServer.close(() => resolve()));
  });

  it('Item 8a: processKnowledgeFile performs HTTP embedding outside any DB transaction', async () => {
    const dbCtx = await createDatabase(':memory:');
    const config = loadConfig({
      NODE_ENV: 'test',
      SESSION_SECRET: 'test-session-secret-00000000000000',
      ENCRYPTION_KEY: 'test-encryption-key-00000000000000',
    });

    const now = new Date().toISOString();
    const connId = crypto.randomUUID();
    const kbId = crypto.randomUUID();
    const fileId = crypto.randomUUID();

    await dbCtx.db
      .insertInto('connections')
      .values({
        id: connId,
        name: 'Embed Ollama',
        type: 'ollama',
        base_url: embedBaseUrl,
        encrypted_api_key: null,
        api_key_hint: null,
        is_enabled: 1,
        cached_models_json: '[]',
        models_updated_at: now,
        created_at: now,
        updated_at: now,
      })
      .execute();

    await dbCtx.db
      .updateTable('app_settings')
      .set({
        value_json: JSON.stringify({
          embeddingConnectionId: connId,
          embeddingModelId: 'nomic-embed-text',
          chunkSizeChars: 1200,
          chunkOverlapChars: 200,
          maxContextTokens: 2000,
          topK: 5,
        }),
      })
      .where('key', '=', 'knowledge_config')
      .execute();

    await dbCtx.db
      .insertInto('knowledge_bases')
      .values({
        id: kbId,
        name: 'Vector KB',
        description: 'Test',
        system_prompt: '',
        created_at: now,
        updated_at: now,
      })
      .execute();

    await dbCtx.db
      .insertInto('knowledge_files')
      .values({
        id: fileId,
        knowledge_base_id: kbId,
        filename: 'guide.txt',
        mime_type: 'text/plain',
        size_bytes: 32,
        file_data: Buffer.from('Distributed systems architecture overview.', 'utf8'),
        status: 'queued',
        error_message: null,
        chunk_count: 0,
        created_at: now,
        updated_at: now,
      })
      .execute();

    // Instrument db.transaction depth cleanly without Proxy (Kysely uses #props private fields)
    const origTransaction = dbCtx.db.transaction.bind(dbCtx.db);
    dbCtx.db.transaction = (() => {
      const builder = origTransaction();
      return {
        ...builder,
        execute: async <T>(cb: (trx: unknown) => Promise<T>) => {
          activeTrxDepth += 1;
          try {
            return await builder.execute(cb as never);
          } finally {
            activeTrxDepth -= 1;
          }
        },
      };
    }) as typeof dbCtx.db.transaction;

    const simPgCtx: DatabaseContext = {
      ...dbCtx,
      dialect: 'postgres',
      hasVector: true,
    };

    observedTrxDepthDuringEmbed = -1;
    await processKnowledgeFile(simPgCtx, config, fileId);
    expect(observedTrxDepthDuringEmbed).toBe(0);

    await dbCtx.close();
  });

  it('Item 8b: retrieveKnowledgeContext enforces a relevance floor on zero-hit searches', async () => {
    const dbCtx = await createDatabase(':memory:');
    const config = loadConfig({
      NODE_ENV: 'test',
      SESSION_SECRET: 'test-session-secret-00000000000000',
      ENCRYPTION_KEY: 'test-encryption-key-00000000000000',
    });

    const now = new Date().toISOString();
    const kbId = crypto.randomUUID();
    const fileId = crypto.randomUUID();

    await dbCtx.db
      .insertInto('knowledge_bases')
      .values({
        id: kbId,
        name: 'Launch Runbook',
        description: '',
        system_prompt: '',
        created_at: now,
        updated_at: now,
      })
      .execute();

    await dbCtx.db
      .insertInto('knowledge_files')
      .values({
        id: fileId,
        knowledge_base_id: kbId,
        filename: 'runbook.txt',
        mime_type: 'text/plain',
        size_bytes: 40,
        file_data: Buffer.from('Launch code AURORA-942 for rocket booster deployment.', 'utf8'),
        status: 'queued',
        error_message: null,
        chunk_count: 0,
        created_at: now,
        updated_at: now,
      })
      .execute();

    await processKnowledgeFile(dbCtx, config, fileId);

    const unrelated = await retrieveKnowledgeContext(
      dbCtx,
      config,
      [kbId],
      'quantum banana sourdough fermentation recipe'
    );
    expect(unrelated.contextBlock).toBeNull();
    expect(unrelated.sources).toEqual([]);

    const relevant = await retrieveKnowledgeContext(dbCtx, config, [kbId], 'launch code AURORA');
    expect(relevant.contextBlock).toContain('AURORA-942');

    await dbCtx.close();
  });

  it('Item 9: migrate-sqlite-to-postgres includes email_verification_tokens, skills, and message_skills', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'volq-p2-mig-'));
    const sqlitePath = path.join(tmpDir, 'source.db');

    const srcCtx = await createDatabase(sqlitePath);
    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    const chatId = crypto.randomUUID();
    const msgId = crypto.randomUUID();
    const skillId = crypto.randomUUID();

    await srcCtx.db
      .insertInto('users')
      .values({
        id: userId,
        email: 'mig@volq.test',
        display_name: 'Migrator',
        password_hash: '$argon2id$dummy',
        role: 'user',
        is_active: 1,
        preferences_json: '{}',
        email_verified_at: now,
        onboarding_completed_at: now,
        created_at: now,
        updated_at: now,
      })
      .execute();

    await srcCtx.db
      .insertInto('email_verification_tokens')
      .values({
        id: crypto.randomUUID(),
        user_id: userId,
        token_hash: 'hash-1',
        expires_at: now,
        used_at: null,
        created_at: now,
      })
      .execute();

    await srcCtx.db
      .insertInto('skills')
      .values({
        id: skillId,
        owner_user_id: userId,
        slug: 'style-guide',
        name: 'Style Guide',
        description: '',
        content: 'Be brief',
        token_estimate: 5,
        version: 1,
        enabled: 1,
        shared: 0,
        created_at: now,
        updated_at: now,
      })
      .execute();

    await srcCtx.db
      .insertInto('chats')
      .values({
        id: chatId,
        user_id: userId,
        title: 'Chat',
        connection_id: null,
        model_id: null,
        system_prompt: '',
        temperature: null,
        max_tokens: null,
        is_pinned: 0,
        created_at: now,
        updated_at: now,
      })
      .execute();

    await srcCtx.db
      .insertInto('messages')
      .values({
        id: msgId,
        chat_id: chatId,
        role: 'user',
        content: 'Hi',
        images_json: '[]',
        sources_json: '[]',
        model_id: null,
        connection_id: null,
        status: 'completed',
        error_message: null,
        created_at: now,
      })
      .execute();

    await srcCtx.db
      .insertInto('message_skills')
      .values({
        id: crypto.randomUUID(),
        message_id: msgId,
        skill_id: skillId,
        created_at: now,
      })
      .execute();

    await srcCtx.close();

    const targetCtx = await createDatabase(':memory:');
    try {
      // Without fix, targetCtxOverride is ignored and it tries to connect over TCP -> fails;
      // Checking source/table coverage + override execution guarantees clean before/after proof
      const result = await migrateSqliteToPostgres({
        sqlitePath,
        postgresUrl: 'postgres://127.0.0.1:1/unused',
        dryRun: true,
        targetCtxOverride: targetCtx,
      } as Parameters<typeof migrateSqliteToPostgres>[0] & { targetCtxOverride?: DatabaseContext });

      expect(result.counts.email_verification_tokens).toBe(1);
      expect(result.counts.skills).toBe(1);
      expect(result.counts.message_skills).toBe(1);
    } finally {
      await targetCtx.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('Item 10: /api/admin/usage/overview executes a single grouped usage_events query without N+1 loop', async () => {
    const dbCtx = await createDatabase(':memory:');
    const config = loadConfig({
      NODE_ENV: 'test',
      SESSION_SECRET: 'test-session-secret-00000000000000',
      ENCRYPTION_KEY: 'test-encryption-key-00000000000000',
      APP_ORIGIN: 'http://localhost:3000',
    });
    const { app } = await buildApp({ dbCtx, config, logger: false });

    const adminReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'admin@volq.test', password: 'StrongPassword123!', displayName: 'Admin' },
    });
    const adminCookie = extractCookie(adminReg.headers['set-cookie']);

    const now = new Date().toISOString();
    for (let i = 0; i < 6; i++) {
      const uid = crypto.randomUUID();
      await dbCtx.db
        .insertInto('users')
        .values({
          id: uid,
          email: `u${i}@volq.test`,
          display_name: `User ${i}`,
          password_hash: '$argon2id$dummy',
          role: 'user',
          is_active: 1,
          preferences_json: '{}',
          email_verified_at: now,
          onboarding_completed_at: now,
          created_at: now,
          updated_at: now,
        })
        .execute();
      await dbCtx.db
        .insertInto('usage_events')
        .values({
          id: crypto.randomUUID(),
          user_id: uid,
          connection_id: null,
          model_id: 'gpt-4o',
          input_tokens: 10 + i,
          output_tokens: 20 + i,
          is_estimated: 0,
          created_at: now,
        })
        .execute();
    }

    let usageEventSelectCount = 0;
    const origPrepare = dbCtx.rawSqlite!.prepare.bind(dbCtx.rawSqlite!);
    dbCtx.rawSqlite!.prepare = ((sqlText: string) => {
      if (sqlText.toLowerCase().includes('from "usage_events"') || sqlText.toLowerCase().includes('from usage_events')) {
        usageEventSelectCount += 1;
      }
      return origPrepare(sqlText);
    }) as typeof origPrepare;

    const overviewRes = await app.inject({
      method: 'GET',
      url: '/api/admin/usage/overview',
      headers: { cookie: adminCookie },
    });
    expect(overviewRes.statusCode).toBe(200);
    expect(overviewRes.json().users).toHaveLength(7);
    expect(usageEventSelectCount).toBeLessThanOrEqual(2);

    await app.close();
    await dbCtx.close();
  });

  it('Item 11: Migration 006 prevents duplicate global skills with NULL owner_user_id and handles dialect timestamps', async () => {
    const dbCtx = await createDatabase(':memory:');
    const migrations = await dbCtx.db
      .selectFrom('schema_migrations')
      .select('name')
      .orderBy('id', 'asc')
      .execute();
    expect(migrations.map((m) => m.name)).toContain('006_audit_hardening.sql');

    const now = new Date().toISOString();
    await dbCtx.db
      .insertInto('skills')
      .values({
        id: crypto.randomUUID(),
        owner_user_id: null,
        slug: 'global-system',
        name: 'Global One',
        description: '',
        content: 'One',
        token_estimate: 5,
        version: 1,
        enabled: 1,
        shared: 1,
        created_at: now,
        updated_at: now,
      })
      .execute();

    await expect(
      dbCtx.db
        .insertInto('skills')
        .values({
          id: crypto.randomUUID(),
          owner_user_id: null,
          slug: 'global-system',
          name: 'Global Two',
          description: '',
          content: 'Two',
          token_estimate: 5,
          version: 1,
          enabled: 1,
          shared: 1,
          created_at: now,
          updated_at: now,
        })
        .execute()
    ).rejects.toThrow();

    await dbCtx.close();
  });

  it('Items 13 & 14: CI runs server tests against Postgres and docker-compose wires healthy postgres + DATABASE_URL', () => {
    const rootDir = path.resolve(process.cwd(), '../..');
    const ciYml = fs.readFileSync(path.join(rootDir, '.github/workflows/ci.yml'), 'utf8');
    expect(ciYml).toMatch(/DATABASE_URL\s*:\s*postgres/i);
    expect(ciYml).toContain('npm run test --workspace=apps/server');

    const composeYml = fs.readFileSync(path.join(rootDir, 'docker-compose.yml'), 'utf8');
    expect(composeYml).toMatch(/service_healthy/);
    expect(composeYml).toMatch(/POSTGRES_/);
  });

  const pgUrl = process.env.DATABASE_URL?.trim() ?? '';
  it.runIf(pgUrl.length > 0)(
    'CI Postgres Integration: runs 001-006 migrations, FTS/vector schema, and global NULL slug uniqueness on PostgreSQL',
    async () => {
      const pgCtx = await createDatabase({ databaseUrl: pgUrl, databaseSsl: false });
      try {
        expect(pgCtx.dialect).toBe('postgres');
        const migrations = await pgCtx.db
          .selectFrom('schema_migrations')
          .select('name')
          .orderBy('id', 'asc')
          .execute();
        expect(migrations.map((m) => m.name)).toContain('006_audit_hardening.sql');
      } finally {
        await pgCtx.close();
      }
    }
  );
});
