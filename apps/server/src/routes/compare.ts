import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import {
  type DatabaseContext,
  DEFAULT_ATTACHMENT_LIMITS,
  DEFAULT_SSRF_POLICY,
  getSetting,
  MAX_IMAGE_BASE64_CHARS,
  type SsrfPolicy,
} from '../db/index.js';
import { resolveSkillsForPrompt, SkillLimitError } from '../lib/chatSkills.js';
import { tryDecryptSecret } from '../lib/crypto.js';
import { retrieveKnowledgeContext } from '../lib/knowledge.js';
import { resolveAccessibleModel } from '../lib/modelCatalog.js';
import {
  type ProviderChatMessage,
  streamChatCompletion,
} from '../lib/providers.js';
import {
  computeUserUsageSummary,
  estimateTokensFromText,
  recordUsageEvent,
} from '../lib/usageLimits.js';
import { makeAuthMiddleware } from '../middleware/auth.js';

const imageSchema = z.object({
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  dataBase64: z.string().min(1).max(MAX_IMAGE_BASE64_CHARS),
});

const compareTargetSchema = z.object({
  connectionId: z.string().min(1),
  modelId: z.string().min(1),
});

const compareStreamSchema = z.object({
  prompt: z.string().trim().min(1).max(100_000),
  images: z.array(imageSchema).max(DEFAULT_ATTACHMENT_LIMITS.maxImagesPerMessage).default([]),
  targets: z.array(compareTargetSchema).min(2).max(4),
  systemPrompt: z.string().max(8000).optional(),
  temperature: z.number().min(0).max(2).nullable().optional(),
  maxTokens: z.number().int().min(1).max(128000).nullable().optional(),
  skillIds: z.array(z.string().min(1).max(100)).optional(),
});

const acceptCompareSchema = z.object({
  prompt: z.string().trim().min(1).max(100_000),
  images: z.array(imageSchema).max(DEFAULT_ATTACHMENT_LIMITS.maxImagesPerMessage).default([]),
  connectionId: z.string().min(1),
  modelId: z.string().min(1),
  response: z.string().min(1).max(500_000),
  systemPrompt: z.string().max(8000).optional(),
  temperature: z.number().min(0).max(2).nullable().optional(),
  maxTokens: z.number().int().min(1).max(128000).nullable().optional(),
});

function writeSseEvent(reply: FastifyReply, payload: unknown): void {
  if (reply.raw.writableEnded) return;
  reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export function registerCompareRoutes(
  app: FastifyInstance,
  dbCtx: DatabaseContext,
  config: AppConfig,
  nowFn: () => Date = () => new Date()
): void {
  const db = dbCtx.db;
  const { authenticate, verifyCsrf } = makeAuthMiddleware(db, config);

  app.post(
    '/api/chats/compare/stream',
    { preHandler: [authenticate, verifyCsrf] },
    async (req, reply) => {
      const body = compareStreamSchema.parse(req.body);
      const seenKeys = new Set<string>();
      for (const t of body.targets) {
        const key = `${t.connectionId}:${t.modelId}`;
        if (seenKeys.has(key)) {
          return reply.code(400).send({ error: 'Choose distinct models to compare' });
        }
        seenKeys.add(key);
      }

      const summary = await computeUserUsageSummary({ db, user: req.auth!.user, nowFn });
      if (summary.blockedMeter) {
        return reply.code(429).send({
          error: `You've reached your ${summary.blockedMeter} usage limit.`,
          code: 'usage_limit_exceeded',
          resetsAt: summary.resetsAt,
        });
      }

      const resolvedTargets = [];
      for (const target of body.targets) {
        const resolved = await resolveAccessibleModel(
          db,
          target.connectionId,
          target.modelId,
          req.auth!.user.role
        );
        if (!resolved.ok) {
          return reply.code(resolved.status).send({ error: resolved.error });
        }
        resolvedTargets.push({ ...resolved, modelId: target.modelId });
      }

      let skillsPromptBlock = '';
      if (body.skillIds !== undefined) {
        try {
          const skillsRes = await resolveSkillsForPrompt({
            db,
            userId: req.auth!.user.id,
            skillIds: body.skillIds,
          });
          skillsPromptBlock = skillsRes.promptBlock;
        } catch (err) {
          if (err instanceof SkillLimitError) {
            return reply.code(err.statusCode).send({ error: err.message });
          }
          throw err;
        }
      } else {
        const skillsRes = await resolveSkillsForPrompt({
          db,
          userId: req.auth!.user.id,
        });
        skillsPromptBlock = skillsRes.promptBlock;
      }

      const [globalSystemPromptRaw, ssrfPolicy] = await Promise.all([
        getSetting<string>(db, 'global_system_prompt', ''),
        getSetting<SsrfPolicy>(db, 'ssrf_policy', DEFAULT_SSRF_POLICY),
      ]);
      const globalSystemPrompt = globalSystemPromptRaw.trim();
      const customSystemPrompt = body.systemPrompt?.trim() ?? '';

      const parentController = new AbortController();
      const onClientClose = () => parentController.abort();
      req.raw.on('close', onClientClose);

      reply.hijack();
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });

      try {
        await Promise.allSettled(
          resolvedTargets.map(async (target, targetIndex) => {
            const startedAt = Date.now();
            writeSseEvent(reply, {
              type: 'start',
              targetIndex,
              connectionId: target.connection.id,
              modelId: target.modelId,
              modelName: target.metadata?.display_name ?? target.modelId,
            });

            let accumulated = '';
            try {
              const kbResult = await retrieveKnowledgeContext(
                dbCtx,
                config,
                target.knowledgeBaseIds,
                body.prompt
              );
              if (kbResult.sources.length > 0) {
                writeSseEvent(reply, {
                  type: 'sources',
                  targetIndex,
                  sources: kbResult.sources,
                });
              }

              const orderedSystemParts = [
                globalSystemPrompt,
                skillsPromptBlock,
                ...kbResult.kbSystemPrompts,
                target.metadata?.system_prompt.trim() ?? '',
                customSystemPrompt,
                kbResult.contextBlock ?? '',
              ].filter(Boolean);

              const providerMessages: ProviderChatMessage[] = [];
              if (orderedSystemParts.length > 0) {
                providerMessages.push({
                  role: 'system',
                  content: orderedSystemParts.join('\n\n'),
                });
              }
              providerMessages.push({
                role: 'user',
                content: body.prompt,
                images: body.images,
              });

              const decrypted = tryDecryptSecret(
                target.connection.encrypted_api_key,
                config.encryptionKey
              );
              if (!decrypted.ok) {
                throw new Error(decrypted.error);
              }

              const streamUsage = await streamChatCompletion({
                connection: target.connection,
                apiKey: decrypted.value,
                ssrfPolicy,
                modelId: target.modelId,
                messages: providerMessages,
                temperature: body.temperature ?? target.metadata?.default_temperature ?? undefined,
                maxTokens: body.maxTokens ?? target.metadata?.default_max_tokens ?? undefined,
                signal: parentController.signal,
                onToken: (delta) => {
                  accumulated += delta;
                  writeSseEvent(reply, { type: 'delta', targetIndex, content: delta });
                },
              });

              const latencyMs = Math.max(1, Date.now() - startedAt);
              const inputTokens =
                streamUsage.inputTokens ??
                estimateTokensFromText(providerMessages.map((m) => m.content).join('\n'));
              const outputTokens =
                streamUsage.outputTokens ?? estimateTokensFromText(accumulated);

              await recordUsageEvent({
                db,
                userId: req.auth!.user.id,
                connectionId: target.connection.id,
                modelId: target.modelId,
                inputTokens,
                outputTokens,
                isEstimated: streamUsage.isEstimated,
                nowFn,
              });

              writeSseEvent(reply, {
                type: 'done',
                targetIndex,
                content: accumulated,
                latencyMs,
                inputTokens,
                outputTokens,
                isEstimated: streamUsage.isEstimated,
              });
            } catch (err) {
              const message =
                parentController.signal.aborted
                  ? 'Stopped'
                  : err instanceof Error
                    ? err.message
                    : 'Model comparison failed';
              writeSseEvent(reply, {
                type: 'error',
                targetIndex,
                error: message,
                partialContent: accumulated,
              });
            }
          })
        );
      } finally {
        req.raw.off('close', onClientClose);
        writeSseEvent(reply, { type: 'complete' });
        if (!reply.raw.writableEnded) {
          reply.raw.end();
        }
      }
    }
  );

  app.post(
    '/api/chats/compare/accept',
    { preHandler: [authenticate, verifyCsrf] },
    async (req, reply) => {
      const body = acceptCompareSchema.parse(req.body);
      const userId = req.auth!.user.id;

      const resolved = await resolveAccessibleModel(
        db,
        body.connectionId,
        body.modelId,
        req.auth!.user.role
      );
      if (!resolved.ok) {
        return reply.code(resolved.status).send({ error: resolved.error });
      }

      const now = nowFn();
      const userCreatedAt = now.toISOString();
      const assistantCreatedAt = new Date(now.getTime() + 1).toISOString();
      const chatId = crypto.randomUUID();
      const userMsgId = crypto.randomUUID();
      const assistantMsgId = crypto.randomUUID();
      const title = body.prompt.replace(/\s+/g, ' ').trim().slice(0, 48) || 'Compared Chat';

      await db.transaction().execute(async (trx) => {
        await trx
          .insertInto('chats')
          .values({
            id: chatId,
            user_id: userId,
            title,
            connection_id: body.connectionId,
            model_id: body.modelId,
            system_prompt: body.systemPrompt ?? '',
            temperature: body.temperature ?? null,
            max_tokens: body.maxTokens ?? null,
            is_pinned: 0,
            created_at: userCreatedAt,
            updated_at: assistantCreatedAt,
          })
          .execute();

        await trx
          .insertInto('messages')
          .values([
            {
              id: userMsgId,
              chat_id: chatId,
              role: 'user',
              content: body.prompt,
              images_json: JSON.stringify(body.images),
              sources_json: '[]',
              model_id: body.modelId,
              connection_id: body.connectionId,
              status: 'completed',
              error_message: null,
              created_at: userCreatedAt,
            },
            {
              id: assistantMsgId,
              chat_id: chatId,
              role: 'assistant',
              content: body.response,
              images_json: '[]',
              sources_json: '[]',
              model_id: body.modelId,
              connection_id: body.connectionId,
              status: 'completed',
              error_message: null,
              created_at: assistantCreatedAt,
            },
          ])
          .execute();
      });

      return reply.code(201).send({
        chat: {
          id: chatId,
          userId,
          title,
          connectionId: body.connectionId,
          modelId: body.modelId,
          systemPrompt: body.systemPrompt ?? '',
          temperature: body.temperature ?? null,
          maxTokens: body.maxTokens ?? null,
          isPinned: false,
          createdAt: userCreatedAt,
          updatedAt: assistantCreatedAt,
        },
        messages: [
          {
            id: userMsgId,
            chatId,
            role: 'user',
            content: body.prompt,
            images: body.images,
            sources: [],
            modelId: body.modelId,
            connectionId: body.connectionId,
            status: 'completed',
            errorMessage: null,
            createdAt: userCreatedAt,
          },
          {
            id: assistantMsgId,
            chatId,
            role: 'assistant',
            content: body.response,
            images: [],
            sources: [],
            modelId: body.modelId,
            connectionId: body.connectionId,
            status: 'completed',
            errorMessage: null,
            createdAt: assistantCreatedAt,
          },
        ],
      });
    }
  );
}
