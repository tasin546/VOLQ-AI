import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import { createDatabase } from '../db/index.js';

function extractCookie(setCookieHeader: string | string[] | undefined): string {
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return first ? (first.split(';')[0] ?? '') : '';
}

async function registerUser(
  app: Awaited<ReturnType<typeof buildApp>>['app'],
  displayName: string,
  email: string
): Promise<{ headers: Record<string, string>; userId: string }> {
  const reg = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { displayName, email, password: 'FreeModelsPass123!' },
  });
  expect(reg.statusCode).toBe(201);
  const cookie = extractCookie(reg.headers['set-cookie']);
  const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } });
  const json = me.json<{ csrfToken: string; user: { id: string } }>();
  return {
    userId: json.user.id,
    headers: { cookie, 'x-csrf-token': json.csrfToken },
  };
}

describe('detectFreeModels pure unit detection (synthetic documented fixtures)', () => {
  it('marks models free when all numeric pricing fields are zero (synthetic OpenRouter-style fixture)', async () => {
    const mod = await import('../lib/freeModels.js');
    // Clearly synthetic fixture based on OpenRouter GET /api/v1/models documented pricing object shape
    const syntheticOpenRouterPayload = {
      data: [
        {
          id: 'synthetic/free-zero-strings:free',
          name: 'Synthetic Free (String Zeros)',
          pricing: { prompt: '0', completion: '0', request: '0', image: '0' },
        },
        {
          id: 'synthetic/free-zero-numbers',
          name: 'Synthetic Free (Numeric Zeros)',
          pricing: { prompt: 0, completion: 0.0 },
        },
        {
          id: 'synthetic/paid-model',
          name: 'Synthetic Paid Model',
          pricing: { prompt: '0.000001', completion: '0.000002' },
        },
      ],
    };

    const res = mod.detectFreeModels('openai_compatible', syntheticOpenRouterPayload);
    expect(res.pricingSupported).toBe(true);
    expect(res.totalCount).toBe(3);
    expect(res.freeCount).toBe(2);
    expect(Array.from(res.freeModelIds)).toEqual([
      'synthetic/free-zero-strings:free',
      'synthetic/free-zero-numbers',
    ]);
  });

  it('excludes models if even one numeric pricing field is non-zero or negative sentinel (-1)', async () => {
    const mod = await import('../lib/freeModels.js');
    const syntheticPayload = {
      data: [
        {
          id: 'synthetic/free-prompt-paid-completion',
          pricing: { prompt: '0', completion: '0.000005' },
        },
        {
          id: 'synthetic/free-tokens-paid-request',
          pricing: { prompt: '0', completion: '0', request: '0.01' },
        },
        {
          id: 'synthetic/dynamic-router-auto',
          pricing: { prompt: '-1', completion: '-1' },
        },
      ],
    };

    const res = mod.detectFreeModels('openai_compatible', syntheticPayload);
    expect(res.pricingSupported).toBe(true);
    expect(res.totalCount).toBe(3);
    expect(res.freeCount).toBe(0);
    expect(res.freeModelIds.size).toBe(0);
  });

  it('reports pricingSupported=false when pricing metadata is missing (synthetic OpenAI-style fixture)', async () => {
    const mod = await import('../lib/freeModels.js');
    // Clearly synthetic fixture based on OpenAI GET /v1/models documented schema (no pricing field)
    const syntheticOpenAiPayload = {
      object: 'list',
      data: [
        { id: 'gpt-4o', object: 'model', created: 1715385600, owned_by: 'openai' },
        { id: 'gpt-4o-mini:free', object: 'model', created: 1715385600, owned_by: 'openai' },
      ],
    };

    const res = mod.detectFreeModels('openai_compatible', syntheticOpenAiPayload);
    expect(res.pricingSupported).toBe(false);
    expect(res.totalCount).toBe(2);
    expect(res.freeCount).toBe(0);
    expect(res.freeModelIds.size).toBe(0);
  });

  it('rejects malformed pricing fields without crashing or false positives', async () => {
    const mod = await import('../lib/freeModels.js');
    const syntheticMalformed = {
      data: [
        { id: 'bad-null', pricing: null },
        { id: 'bad-empty-obj', pricing: {} },
        { id: 'bad-string', pricing: { prompt: 'free', completion: '0' } },
        { id: 'bad-blank', pricing: { prompt: '', completion: '0' } },
        { id: 'bad-array', pricing: ['0'] },
        { id: 'bad-bool', pricing: { prompt: true, completion: 0 } },
      ],
    };

    const res = mod.detectFreeModels('openai_compatible', syntheticMalformed);
    expect(res.pricingSupported).toBe(false);
    expect(res.totalCount).toBe(6);
    expect(res.freeCount).toBe(0);
  });

  it('handles empty lists and ollama providers safely', async () => {
    const mod = await import('../lib/freeModels.js');
    const emptyRes = mod.detectFreeModels('openai_compatible', { object: 'list', data: [] });
    expect(emptyRes.pricingSupported).toBe(false);
    expect(emptyRes.totalCount).toBe(0);
    expect(emptyRes.freeCount).toBe(0);

    const ollamaRes = mod.detectFreeModels('ollama', {
      models: [{ name: 'llama3.2:latest', pricing: { prompt: '0', completion: '0' } }],
    });
    expect(ollamaRes.pricingSupported).toBe(false);
  });
});

describe('Free models only integration: migration, filtering, existing chats, RBAC, secrets', () => {
  let mockServer: http.Server;
  let mockUrl = '';
  let mockMode: 'with_pricing' | 'only_paid' | 'no_pricing' = 'with_pricing';

  beforeAll(async () => {
    mockServer = http.createServer((req, res) => {
      if (req.url === '/v1/models') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        if (mockMode === 'with_pricing') {
          res.end(
            JSON.stringify({
              object: 'list',
              data: [
                {
                  id: 'vendor/free-alpha',
                  name: 'Free Alpha',
                  pricing: { prompt: '0', completion: '0' },
                },
                {
                  id: 'vendor/paid-beta',
                  name: 'Paid Beta',
                  pricing: { prompt: '0.0005', completion: '0.0015' },
                },
              ],
            })
          );
        } else if (mockMode === 'only_paid') {
          res.end(
            JSON.stringify({
              object: 'list',
              data: [
                {
                  id: 'vendor/paid-only',
                  name: 'Paid Only',
                  pricing: { prompt: '0.001', completion: '0.002' },
                },
              ],
            })
          );
        } else {
          res.end(
            JSON.stringify({
              object: 'list',
              data: [
                { id: 'vendor/plain-model', object: 'model', created: 1700000000, owned_by: 'v' },
              ],
            })
          );
        }
        return;
      }
      if (req.url === '/v1/chat/completions' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write('data: {"choices":[{"delta":{"content":"Hi from paid model"}}]}\n\n');
        res.write('data: {"usage":{"prompt_tokens":5,"completion_tokens":4}}\n\n');
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => {
      mockServer.listen(0, '127.0.0.1', () => {
        const addr = mockServer.address();
        if (addr && typeof addr === 'object') mockUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
  });

  it('migrates SQLite defaulting free_models_only=0, filters refresh & picker, preserves old chats, and enforces RBAC', async () => {
    const dbCtx = await createDatabase({
      databasePath: ':memory:',
      logger: { info: () => {}, warn: () => {} },
    });
    const config = loadConfig({
      NODE_ENV: 'test',
      DATABASE_PATH: ':memory:',
      SESSION_SECRET: 'test-session-secret-free-models-32ch',
      ENCRYPTION_KEY: 'test-encrypt-secret-free-models-32ch',
    });
    const { app } = await buildApp({ config, dbCtx, logger: false });

    try {
      const migrations = await dbCtx.db
        .selectFrom('schema_migrations')
        .select('name')
        .orderBy('id', 'asc')
        .execute();
      expect(migrations.map((m) => m.name)).toContain('008_free_models_only.sql');

      const admin = await registerUser(app, 'Admin Free', 'admin-free@local.test');
      const user = await registerUser(app, 'User Free', 'user-free@local.test');
      const secretKey = 'sk-super-secret-provider-key-should-never-leak';

      await app.inject({
        method: 'PUT',
        url: '/api/admin/ssrf-policy',
        headers: admin.headers,
        payload: { allowPrivateNetworks: true, allowlist: [], denylist: [] },
      });

      // Non-admin rejected from admin connections routes
      const nonAdminCreate = await app.inject({
        method: 'POST',
        url: '/api/admin/connections',
        headers: user.headers,
        payload: { name: 'X', type: 'openai_compatible', baseUrl: mockUrl },
      });
      expect(nonAdminCreate.statusCode).toBe(403);

      // Existing-style connection defaults freeModelsOnly=false
      mockMode = 'with_pricing';
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/admin/connections',
        headers: admin.headers,
        payload: {
          name: 'Pricing Mock',
          type: 'openai_compatible',
          baseUrl: mockUrl,
          apiKey: secretKey,
        },
      });
      expect(createRes.statusCode).toBe(201);
      expect(createRes.body).not.toContain(secretKey);
      const createdConn = createRes.json<{
        connection: { id: string; freeModelsOnly: boolean };
      }>().connection;
      expect(createdConn.freeModelsOnly).toBe(false);

      // Initial refresh imports both free & paid models
      const refreshAll = await app.inject({
        method: 'POST',
        url: '/api/models/refresh',
        headers: admin.headers,
      });
      expect(refreshAll.statusCode).toBe(200);
      expect(refreshAll.body).not.toContain(secretKey);
      const allModels = refreshAll.json<{ models: Array<{ id: string; isFree?: boolean }> }>().models;
      expect(allModels.map((m) => m.id)).toEqual(['vendor/free-alpha', 'vendor/paid-beta']);
      expect(allModels.find((m) => m.id === 'vendor/free-alpha')?.isFree).toBe(true);
      expect(allModels.find((m) => m.id === 'vendor/paid-beta')?.isFree).toBe(false);

      // User starts a chat with the paid model
      const chatRes = await app.inject({
        method: 'POST',
        url: '/api/chats',
        headers: user.headers,
        payload: {
          title: 'Legacy Paid Chat',
          connectionId: createdConn.id,
          modelId: 'vendor/paid-beta',
        },
      });
      expect(chatRes.statusCode).toBe(201);
      const chatId = chatRes.json<{ chat: { id: string } }>().chat.id;
      await app.inject({
        method: 'POST',
        url: `/api/chats/${chatId}/messages/stream`,
        headers: user.headers,
        payload: { content: 'Hello paid' },
      });

      // Toggle freeModelsOnly ON -> test reports "1 of 2" and filters cached/picker models
      const patchOn = await app.inject({
        method: 'PATCH',
        url: `/api/admin/connections/${createdConn.id}`,
        headers: admin.headers,
        payload: { freeModelsOnly: true },
      });
      expect(patchOn.statusCode).toBe(200);
      expect(patchOn.json<{ connection: { freeModelsOnly: boolean } }>().connection.freeModelsOnly).toBe(true);

      const testRes = await app.inject({
        method: 'POST',
        url: `/api/admin/connections/${createdConn.id}/test`,
        headers: admin.headers,
      });
      expect(testRes.statusCode).toBe(200);
      expect(testRes.body).not.toContain(secretKey);
      const testJson = testRes.json<{
        ok: boolean;
        pricingSupported: boolean;
        totalCount: number;
        freeCount: number;
        models: Array<{ id: string }>;
      }>();
      expect(testJson.ok).toBe(true);
      expect(testJson.pricingSupported).toBe(true);
      expect(testJson.totalCount).toBe(2);
      expect(testJson.freeCount).toBe(1);
      expect(testJson.models.map((m) => m.id)).toEqual(['vendor/free-alpha']);

      // User GET /api/models sees ONLY the free model
      const listFiltered = await app.inject({
        method: 'GET',
        url: '/api/models',
        headers: user.headers,
      });
      expect(listFiltered.statusCode).toBe(200);
      expect(
        listFiltered.json<{ models: Array<{ id: string }> }>().models.map((m) => m.id)
      ).toEqual(['vendor/free-alpha']);

      // Existing chat & messages are preserved, but new sends to filtered paid model are rejected
      const existingChatGet = await app.inject({
        method: 'GET',
        url: `/api/chats/${chatId}`,
        headers: user.headers,
      });
      expect(existingChatGet.statusCode).toBe(200);
      expect(existingChatGet.json<{ messages: unknown[] }>().messages).toHaveLength(2);

      const sendFilteredModel = await app.inject({
        method: 'POST',
        url: `/api/chats/${chatId}/messages/stream`,
        headers: user.headers,
        payload: { content: 'Try paid again' },
      });
      expect(sendFilteredModel.statusCode).toBe(404);

      // 0 free models edge case: connection stays saved, picker has 0 models for that connection
      mockMode = 'only_paid';
      const zeroRefresh = await app.inject({
        method: 'POST',
        url: '/api/models/refresh',
        headers: admin.headers,
      });
      expect(zeroRefresh.statusCode).toBe(200);
      expect(zeroRefresh.json<{ models: unknown[] }>().models).toEqual([]);

      // Toggle OFF -> restores full list on refresh
      mockMode = 'with_pricing';
      await app.inject({
        method: 'PATCH',
        url: `/api/admin/connections/${createdConn.id}`,
        headers: admin.headers,
        payload: { freeModelsOnly: false },
      });
      const refreshRestored = await app.inject({
        method: 'POST',
        url: '/api/models/refresh',
        headers: admin.headers,
      });
      expect(
        refreshRestored.json<{ models: Array<{ id: string }> }>().models.map((m) => m.id)
      ).toEqual(['vendor/free-alpha', 'vendor/paid-beta']);
    } finally {
      await app.close();
      await dbCtx.close();
    }
  });
});
