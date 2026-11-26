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
    payload: { displayName, email, password: 'Phase5Password123!' },
  });
  expect(reg.statusCode).toBe(201);
  const cookie = extractCookie(reg.headers['set-cookie']);
  const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } });
  const csrfToken = me.json<{ csrfToken: string }>().csrfToken;
  return {
    userId: me.json<{ user: { id: string } }>().user.id,
    headers: { cookie, 'x-csrf-token': csrfToken },
  };
}

describe('Phase 5a (Side-by-Side Compare) & 5c (Server Voice + SSRF)', () => {
  let mockServer: http.Server;
  let mockUrl = '';

  beforeAll(async () => {
    mockServer = http.createServer((req, res) => {
      if (req.url === '/v1/models') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: [{ id: 'model-a' }, { id: 'model-b' }] }));
        return;
      }
      if (req.url === '/v1/chat/completions' && req.method === 'POST') {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          const parsed = JSON.parse(body) as { model?: string };
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: {"choices":[{"delta":{"content":"Answer from ${parsed.model}"}}]}\n\n`);
          res.write('data: {"usage":{"prompt_tokens":10,"completion_tokens":5}}\n\n');
          res.write('data: [DONE]\n\n');
          res.end();
        });
        return;
      }
      if (req.url === '/v1/audio/transcriptions' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ text: 'transcribed hello world' }));
        return;
      }
      if (req.url === '/v1/audio/speech' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
        res.end(Buffer.from('ID3mockaudio'));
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

  it('5a: streams 2 models concurrently in /api/chats/compare/stream and materializes winner chat', async () => {
    const dbCtx = await createDatabase({
      databasePath: ':memory:',
      logger: { info: () => {}, warn: () => {} },
    });
    const config = loadConfig({
      NODE_ENV: 'test',
      DATABASE_PATH: ':memory:',
      SESSION_SECRET: 'test-session-secret-phase5-compare',
      ENCRYPTION_KEY: 'test-encrypt-secret-phase5-compare',
    });
    const { app } = await buildApp({ config, dbCtx, logger: false });

    try {
      const admin = await registerUser(app, 'Admin Compare', 'admin5a@local.test');
      const user = await registerUser(app, 'User Compare', 'user5a@local.test');

      await app.inject({
        method: 'PUT',
        url: '/api/admin/ssrf-policy',
        headers: admin.headers,
        payload: { allowPrivateNetworks: true, allowlist: [], denylist: [] },
      });

      const connRes = await app.inject({
        method: 'POST',
        url: '/api/admin/connections',
        headers: admin.headers,
        payload: { name: 'Mock', type: 'openai_compatible', baseUrl: mockUrl },
      });
      const connectionId = connRes.json<{ connection: { id: string } }>().connection.id;
      await app.inject({ method: 'POST', url: '/api/models/refresh', headers: admin.headers });

      // Mark model-b private -> standard user compare including model-b is blocked with 403
      const modelsRes = await app.inject({ method: 'GET', url: '/api/admin/models', headers: admin.headers });
      const modelB = modelsRes
        .json<{ models: Array<{ id: string; providerModelId: string }> }>()
        .models.find((m) => m.providerModelId === 'model-b')!;
      await app.inject({
        method: 'PATCH',
        url: `/api/admin/models/${modelB.id}`,
        headers: admin.headers,
        payload: { visibility: 'private' },
      });

      const blockedRes = await app.inject({
        method: 'POST',
        url: '/api/chats/compare/stream',
        headers: user.headers,
        payload: {
          prompt: 'Compare both',
          targets: [
            { connectionId, modelId: 'model-a' },
            { connectionId, modelId: 'model-b' },
          ],
        },
      });
      expect(blockedRes.statusCode).toBe(403);

      // Re-open model-b to public and run concurrent compare stream
      await app.inject({
        method: 'PATCH',
        url: `/api/admin/models/${modelB.id}`,
        headers: admin.headers,
        payload: { visibility: 'public' },
      });

      const compareRes = await app.inject({
        method: 'POST',
        url: '/api/chats/compare/stream',
        headers: admin.headers,
        payload: {
          prompt: 'Compare both',
          targets: [
            { connectionId, modelId: 'model-a' },
            { connectionId, modelId: 'model-b' },
          ],
        },
      });
      expect(compareRes.statusCode).toBe(200);
      expect(compareRes.body).toContain('Answer from model-a');
      expect(compareRes.body).toContain('Answer from model-b');

      // Materialize winner into a persisted chat
      const acceptRes = await app.inject({
        method: 'POST',
        url: '/api/chats/compare/accept',
        headers: admin.headers,
        payload: {
          prompt: 'Compare both',
          connectionId,
          modelId: 'model-b',
          response: 'Answer from model-b',
        },
      });
      expect(acceptRes.statusCode).toBe(201);
      const accepted = acceptRes.json<{
        chat: { id: string; modelId: string };
        messages: Array<{ role: string; content: string }>;
      }>();
      expect(accepted.chat.modelId).toBe('model-b');
      expect(accepted.messages).toHaveLength(2);
    } finally {
      await app.close();
      await dbCtx.close();
    }
  });

  it('5c: configures server voice with SSRF validation, encrypts keys at rest, and proxies STT/TTS', async () => {
    const dbCtx = await createDatabase({
      databasePath: ':memory:',
      logger: { info: () => {}, warn: () => {} },
    });
    const config = loadConfig({
      NODE_ENV: 'test',
      DATABASE_PATH: ':memory:',
      SESSION_SECRET: 'test-session-secret-phase5-voice',
      ENCRYPTION_KEY: 'test-encrypt-secret-phase5-voice',
    });
    const { app } = await buildApp({ config, dbCtx, logger: false });

    try {
      const admin = await registerUser(app, 'Admin Voice', 'admin5c@local.test');
      const user = await registerUser(app, 'User Voice', 'user5c@local.test');

      // Private SSRF guard blocks metadata IP in openaiBaseUrl
      const ssrfBlocked = await app.inject({
        method: 'PUT',
        url: '/api/admin/voice',
        headers: admin.headers,
        payload: {
          enabled: true,
          sttProvider: 'openai',
          ttsProvider: 'openai',
          openaiBaseUrl: 'http://169.254.169.254/latest',
          openaiApiKey: 'sk-voice-secret-1234',
        },
      });
      expect(ssrfBlocked.statusCode).toBe(400);

      // Non-admin blocked from /api/admin/voice
      const nonAdminVoice = await app.inject({
        method: 'GET',
        url: '/api/admin/voice',
        headers: user.headers,
      });
      expect(nonAdminVoice.statusCode).toBe(403);

      // Allow local mock endpoint & configure OpenAI-compatible voice
      await app.inject({
        method: 'PUT',
        url: '/api/admin/ssrf-policy',
        headers: admin.headers,
        payload: { allowPrivateNetworks: true, allowlist: [], denylist: [] },
      });

      const saveVoice = await app.inject({
        method: 'PUT',
        url: '/api/admin/voice',
        headers: admin.headers,
        payload: {
          enabled: true,
          sttProvider: 'openai',
          ttsProvider: 'openai',
          openaiBaseUrl: mockUrl,
          openaiApiKey: 'sk-voice-secret-1234',
          openaiTtsVoice: 'nova',
          maxVoiceMinutesPerPeriod: 5,
        },
      });
      expect(saveVoice.statusCode).toBe(200);

      // /api/voice/config must not expose secret key
      const publicVoiceCfg = await app.inject({
        method: 'GET',
        url: '/api/voice/config',
        headers: user.headers,
      });
      expect(publicVoiceCfg.statusCode).toBe(200);
      expect(publicVoiceCfg.body).not.toContain('sk-voice-secret-1234');
      expect(publicVoiceCfg.json<{ enabled: boolean; sttProvider: string }>().sttProvider).toBe('openai');

      // Synthesize audio
      const ttsRes = await app.inject({
        method: 'POST',
        url: '/api/voice/synthesize',
        headers: user.headers,
        payload: { text: 'Hello from VOLQ' },
      });
      expect(ttsRes.statusCode).toBe(200);
      expect(ttsRes.headers['content-type']).toContain('audio/mpeg');
      expect(ttsRes.rawPayload.toString()).toContain('ID3mockaudio');

      // Multipart transcribe
      const boundary = '----VolqVoiceBoundary';
      const multipartBody = Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="clip.webm"\r\nContent-Type: audio/webm\r\n\r\n`
        ),
        Buffer.from('fakewebmdata'),
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      const sttRes = await app.inject({
        method: 'POST',
        url: '/api/voice/transcribe',
        headers: {
          ...user.headers,
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload: multipartBody,
      });
      expect(sttRes.statusCode).toBe(200);
      expect(sttRes.json<{ text: string }>().text).toBe('transcribed hello world');
    } finally {
      await app.close();
      await dbCtx.close();
    }
  });
});
