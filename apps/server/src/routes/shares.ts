import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { DatabaseSchema } from '../db/index.js';
import { makeAuthMiddleware } from '../middleware/auth.js';

const shareParamSchema = z.object({
  id: z.string().min(1).max(100),
});

const tokenParamSchema = z.object({
  token: z.string().min(16).max(200),
});

const publicShareRateLimit = {
  rateLimit: {
    max: 60,
    timeWindow: '1 minute',
  },
};

interface SharedMessageSnapshot {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images: Array<{ mimeType: string; dataBase64: string }>;
  modelId: string | null;
  createdAt: string;
}

function hashShareToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function registerShareRoutes(
  app: FastifyInstance,
  db: Kysely<DatabaseSchema>,
  config: AppConfig
): void {
  const { authenticate, verifyCsrf } = makeAuthMiddleware(db, config);

  app.get(
    '/api/chats/:id/share',
    { preHandler: [authenticate] },
    async (req, reply) => {
      const { id } = shareParamSchema.parse(req.params);
      const chat = await db
        .selectFrom('chats')
        .select(['id'])
        .where('id', '=', id)
        .where('user_id', '=', req.auth!.user.id)
        .executeTakeFirst();
      if (!chat) {
        return reply.code(404).send({ error: 'Chat not found' });
      }

      const active = await db
        .selectFrom('chat_shares')
        .select(['id', 'title', 'created_at'])
        .where('chat_id', '=', chat.id)
        .where('revoked_at', 'is', null)
        .orderBy('created_at', 'desc')
        .executeTakeFirst();

      return {
        share: active
          ? {
              id: active.id,
              title: active.title,
              createdAt: active.created_at,
            }
          : null,
      };
    }
  );

  app.post(
    '/api/chats/:id/share',
    { preHandler: [authenticate, verifyCsrf] },
    async (req, reply) => {
      const { id } = shareParamSchema.parse(req.params);
      const userId = req.auth!.user.id;

      const chat = await db
        .selectFrom('chats')
        .select(['id', 'title'])
        .where('id', '=', id)
        .where('user_id', '=', userId)
        .executeTakeFirst();
      if (!chat) {
        return reply.code(404).send({ error: 'Chat not found' });
      }

      const rows = await db
        .selectFrom('messages')
        .select(['id', 'role', 'content', 'images_json', 'model_id', 'status', 'created_at'])
        .where('chat_id', '=', chat.id)
        .orderBy('created_at', 'asc')
        .execute();

      const snapshot: SharedMessageSnapshot[] = rows
        .filter((r) => (r.role === 'user' || r.role === 'assistant') && r.status !== 'error')
        .map((r) => ({
          id: r.id,
          role: r.role as 'user' | 'assistant',
          content: r.content,
          images: parseJsonSafe<Array<{ mimeType: string; dataBase64: string }>>(r.images_json, []),
          modelId: r.model_id,
          createdAt: r.created_at,
        }));

      const now = new Date().toISOString();
      const token = crypto.randomBytes(32).toString('base64url');
      const tokenHash = hashShareToken(token);
      const shareId = crypto.randomUUID();

      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('chat_shares')
          .set({ revoked_at: now })
          .where('chat_id', '=', chat.id)
          .where('revoked_at', 'is', null)
          .execute();

        await trx
          .insertInto('chat_shares')
          .values({
            id: shareId,
            chat_id: chat.id,
            user_id: userId,
            token_hash: tokenHash,
            title: chat.title,
            messages_snapshot_json: JSON.stringify(snapshot),
            created_at: now,
            revoked_at: null,
          })
          .execute();
      });

      return reply.code(201).send({
        share: {
          id: shareId,
          token,
          url: `/share/${token}`,
          title: chat.title,
          createdAt: now,
        },
      });
    }
  );

  app.delete(
    '/api/chats/:id/share',
    { preHandler: [authenticate, verifyCsrf] },
    async (req, reply) => {
      const { id } = shareParamSchema.parse(req.params);
      const chat = await db
        .selectFrom('chats')
        .select(['id'])
        .where('id', '=', id)
        .where('user_id', '=', req.auth!.user.id)
        .executeTakeFirst();
      if (!chat) {
        return reply.code(404).send({ error: 'Chat not found' });
      }

      const now = new Date().toISOString();
      await db
        .updateTable('chat_shares')
        .set({ revoked_at: now })
        .where('chat_id', '=', chat.id)
        .where('revoked_at', 'is', null)
        .execute();

      return { ok: true };
    }
  );

  app.get(
    '/api/shares/:token',
    { config: publicShareRateLimit },
    async (req, reply) => {
      const { token } = tokenParamSchema.parse(req.params);
      const tokenHash = hashShareToken(token);

      const row = await db
        .selectFrom('chat_shares')
        .select(['id', 'title', 'messages_snapshot_json', 'created_at', 'revoked_at'])
        .where('token_hash', '=', tokenHash)
        .executeTakeFirst();

      if (!row || row.revoked_at !== null) {
        return reply.code(404).send({ error: 'Shared conversation not found or revoked' });
      }

      reply.header('Cache-Control', 'no-store');
      return {
        share: {
          id: row.id,
          title: row.title,
          createdAt: row.created_at,
          messages: parseJsonSafe<SharedMessageSnapshot[]>(row.messages_snapshot_json, []),
        },
      };
    }
  );
}
