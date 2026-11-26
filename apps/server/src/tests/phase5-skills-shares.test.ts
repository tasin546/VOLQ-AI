import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import { createDatabase, DEFAULT_SKILLS_LIMITS } from '../db/index.js';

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
  const csrfToken = me.json<{ csrfToken: string; user: { id: string } }>().csrfToken;
  return {
    userId: me.json<{ user: { id: string } }>().user.id,
    headers: { cookie, 'x-csrf-token': csrfToken },
  };
}

describe('Phase 5b (Skills limits & injection) & 5d (Revocable chat shares)', () => {
  let mockLlm: http.Server;
  let mockLlmUrl = '';
  let capturedMessages: Array<{ role: string; content: string }> = [];

  beforeAll(async () => {
    mockLlm = http.createServer((req, res) => {
      if (req.url === '/v1/models') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: [{ id: 'demo-fast' }] }));
        return;
      }
      if (req.url === '/v1/chat/completions' && req.method === 'POST') {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          const parsed = JSON.parse(body) as {
            messages?: Array<{ role: string; content: string }>;
          };
          capturedMessages = parsed.messages ?? [];
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write('data: {"choices":[{"delta":{"content":"Reply ok"}}]}\n\n');
          res.write('data: {"usage":{"prompt_tokens":12,"completion_tokens":4}}\n\n');
          res.write('data: [DONE]\n\n');
          res.end();
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => {
      mockLlm.listen(0, '127.0.0.1', () => {
        const addr = mockLlm.address();
        if (addr && typeof addr === 'object') mockLlmUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => mockLlm.close(() => resolve()));
  });

  it('5b: enforces skills_limits, rejects exceeding maxSkillTokens/maxSkillsPerMessage, and records message_skills', async () => {
    const dbCtx = await createDatabase({
      databasePath: ':memory:',
      logger: { info: () => {}, warn: () => {} },
    });
    const config = loadConfig({
      NODE_ENV: 'test',
      DATABASE_PATH: ':memory:',
      SESSION_SECRET: 'test-session-secret-phase5-skills-shares',
      ENCRYPTION_KEY: 'test-encrypt-secret-phase5-skills-shares',
    });
    const { app } = await buildApp({ config, dbCtx, logger: false });

    try {
      const admin = await registerUser(app, 'Admin FiveB', 'admin5b@local.test');
      const user = await registerUser(app, 'User FiveB', 'user5b@local.test');

      // Allow local connection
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
        payload: { name: 'Mock', type: 'openai_compatible', baseUrl: mockLlmUrl },
      });
      const connectionId = connRes.json<{ connection: { id: string } }>().connection.id;
      await app.inject({ method: 'POST', url: '/api/models/refresh', headers: admin.headers });

      // Admin tightens skills limits
      const putLimits = await app.inject({
        method: 'PUT',
        url: '/api/admin/skills/limits',
        headers: admin.headers,
        payload: {
          maxSkillTokens: 20,
          maxSkillsPerUser: 2,
          maxSkillsPerMessage: 1,
          allowUserSharing: false,
        },
      });
      expect(putLimits.statusCode).toBe(200);

      // Standard user GET /api/skills includes current limits
      const listRes = await app.inject({ method: 'GET', url: '/api/skills', headers: user.headers });
      expect(listRes.statusCode).toBe(200);
      expect(listRes.json<{ limits: typeof DEFAULT_SKILLS_LIMITS }>().limits.maxSkillsPerMessage).toBe(1);

      // Token limit enforcement (>20 estimated tokens = >80 chars)
      const tooBig = await app.inject({
        method: 'POST',
        url: '/api/skills',
        headers: user.headers,
        payload: {
          name: 'Too Big',
          slug: 'too-big',
          content: 'A'.repeat(120),
        },
      });
      expect(tooBig.statusCode).toBe(400);

      // Create 2 small skills (within limit)
      const s1Res = await app.inject({
        method: 'POST',
        url: '/api/skills',
        headers: user.headers,
        payload: { name: 'Skill One', slug: 'skill-one', content: 'Always be brief.', enabled: true },
      });
      expect(s1Res.statusCode).toBe(201);
      const skill1Id = s1Res.json<{ skill: { id: string } }>().skill.id;

      const s2Res = await app.inject({
        method: 'POST',
        url: '/api/skills',
        headers: user.headers,
        payload: { name: 'Skill Two', slug: 'skill-two', content: 'Use bullet points.', enabled: true },
      });
      expect(s2Res.statusCode).toBe(201);
      const skill2Id = s2Res.json<{ skill: { id: string } }>().skill.id;

      // 3rd skill exceeds maxSkillsPerUser=2
      const s3Res = await app.inject({
        method: 'POST',
        url: '/api/skills',
        headers: user.headers,
        payload: { name: 'Skill Three', slug: 'skill-three', content: 'Short', enabled: true },
      });
      expect(s3Res.statusCode).toBe(400);

      const chatRes = await app.inject({
        method: 'POST',
        url: '/api/chats',
        headers: user.headers,
        payload: { title: 'Skill Test Chat', connectionId, modelId: 'demo-fast' },
      });
      const chatId = chatRes.json<{ chat: { id: string } }>().chat.id;

      // Passing 2 skillIds fails when maxSkillsPerMessage=1
      const tooManyPerMsg = await app.inject({
        method: 'POST',
        url: `/api/chats/${chatId}/messages/stream`,
        headers: user.headers,
        payload: { content: 'hi', skillIds: [skill1Id, skill2Id] },
      });
      expect(tooManyPerMsg.statusCode).toBe(400);

      // Passing 1 valid skillId injects only that skill and logs message_skills row
      capturedMessages = [];
      const streamRes = await app.inject({
        method: 'POST',
        url: `/api/chats/${chatId}/messages/stream`,
        headers: user.headers,
        payload: { content: 'hello skill', skillIds: [skill1Id] },
      });
      expect(streamRes.statusCode).toBe(200);
      const sysMsg = capturedMessages.find((m) => m.role === 'system')?.content ?? '';
      expect(sysMsg).toContain('Skill One');
      expect(sysMsg).not.toContain('Skill Two');

      const recorded = await dbCtx.db.selectFrom('message_skills').selectAll().execute();
      expect(recorded).toHaveLength(1);
      expect(recorded[0]!.skill_id).toBe(skill1Id);
    } finally {
      await app.close();
      await dbCtx.close();
    }
  });

  it('5d: creates revocable read-only share links with IDOR protection and zero user/account leaks', async () => {
    const dbCtx = await createDatabase({
      databasePath: ':memory:',
      logger: { info: () => {}, warn: () => {} },
    });
    const config = loadConfig({
      NODE_ENV: 'test',
      DATABASE_PATH: ':memory:',
      SESSION_SECRET: 'test-session-secret-phase5-shares',
      ENCRYPTION_KEY: 'test-encrypt-secret-phase5-shares',
    });
    const { app } = await buildApp({ config, dbCtx, logger: false });

    try {
      const owner = await registerUser(app, 'Owner User', 'owner5d@local.test');
      const other = await registerUser(app, 'Other User', 'other5d@local.test');

      const chatRes = await app.inject({
        method: 'POST',
        url: '/api/chats',
        headers: owner.headers,
        payload: { title: 'Public Design Notes' },
      });
      const chatId = chatRes.json<{ chat: { id: string } }>().chat.id;

      await dbCtx.db
        .insertInto('messages')
        .values({
          id: 'msg-share-1',
          chat_id: chatId,
          role: 'user',
          content: 'How does VOLQ share securely?',
          images_json: '[]',
          sources_json: '[]',
          model_id: null,
          connection_id: null,
          status: 'completed',
          error_message: null,
          created_at: new Date().toISOString(),
        })
        .execute();

      // Other user cannot share owner's chat
      const otherShare = await app.inject({
        method: 'POST',
        url: `/api/chats/${chatId}/share`,
        headers: other.headers,
      });
      expect(otherShare.statusCode).toBe(404);

      // Owner creates share link
      const createShare = await app.inject({
        method: 'POST',
        url: `/api/chats/${chatId}/share`,
        headers: owner.headers,
      });
      expect(createShare.statusCode).toBe(201);
      const { share } = createShare.json<{
        share: { id: string; token: string; url: string; title: string };
      }>();
      expect(share.token.length).toBeGreaterThanOrEqual(24);

      // Public unauthenticated fetch returns snapshot without email/userId
      const publicGet = await app.inject({
        method: 'GET',
        url: `/api/shares/${share.token}`,
      });
      expect(publicGet.statusCode).toBe(200);
      const publicBodyText = publicGet.body;
      expect(publicBodyText).toContain('Public Design Notes');
      expect(publicBodyText).toContain('How does VOLQ share securely?');
      expect(publicBodyText).not.toContain('owner5d@local.test');
      expect(publicBodyText).not.toContain(owner.userId);

      // Other user cannot revoke
      const otherRevoke = await app.inject({
        method: 'DELETE',
        url: `/api/chats/${chatId}/share`,
        headers: other.headers,
      });
      expect(otherRevoke.statusCode).toBe(404);

      // Owner revokes -> subsequent GET /api/shares/:token returns 404
      const ownerRevoke = await app.inject({
        method: 'DELETE',
        url: `/api/chats/${chatId}/share`,
        headers: owner.headers,
      });
      expect(ownerRevoke.statusCode).toBe(200);

      const afterRevoke = await app.inject({
        method: 'GET',
        url: `/api/shares/${share.token}`,
      });
      expect(afterRevoke.statusCode).toBe(404);
    } finally {
      await app.close();
      await dbCtx.close();
    }
  });
});
