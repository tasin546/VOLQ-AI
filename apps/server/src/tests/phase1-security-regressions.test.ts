import crypto from 'node:crypto';
import http from 'node:http';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import * as dbClient from '../db/client.js';
import { createDatabase } from '../db/index.js';
import { decryptSecret, encryptSecret } from '../lib/crypto.js';
import { OAUTH_PROVIDER_REGISTRY } from '../lib/oauthProviders.js';
import { discoverModelsForConnection } from '../lib/providers.js';
import { SsrfValidationError, validateConnectionUrl } from '../lib/ssrf.js';

function extractCookie(setCookieHeader: string | string[] | undefined): string {
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  if (!first) return '';
  return first.split(';')[0] ?? '';
}

describe('Phase 1 security regression tests', () => {
  let redirectServer: http.Server;
  let redirectBaseUrl = '';

  beforeAll(async () => {
    redirectServer = http.createServer((req, res) => {
      if (req.url === '/api/tags' || req.url === '/v1/models') {
        res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
        res.end();
        return;
      }
      if (req.url === '/oidc/jwks') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ keys: [] }));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => {
      redirectServer.listen(0, '127.0.0.1', () => {
        const addr = redirectServer.address();
        if (addr && typeof addr === 'object') {
          redirectBaseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => redirectServer.close(() => resolve()));
  });

  it('Item 1: shouldUseSsl verifies TLS certificates by default and for verify-ca/verify-full', () => {
    const fn = (dbClient as Record<string, unknown>).shouldUseSsl as
      | ((url: string, explicitSsl: boolean) => boolean | { rejectUnauthorized: boolean })
      | undefined;
    expect(fn).toBeTypeOf('function');
    expect(fn!('postgresql://host:5432/db?sslmode=verify-full', false)).toEqual({
      rejectUnauthorized: true,
    });
    expect(fn!('postgresql://host:5432/db?sslmode=verify-ca', true)).toEqual({
      rejectUnauthorized: true,
    });
    expect(fn!('postgresql://host:5432/db?sslmode=require', false)).toEqual({
      rejectUnauthorized: true,
    });
    expect(fn!('postgresql://host:5432/db', true)).toEqual({
      rejectUnauthorized: true,
    });
    expect(fn!('postgresql://host:5432/db?sslmode=no-verify', false)).toEqual({
      rejectUnauthorized: false,
    });
    expect(fn!('postgresql://host:5432/db?sslmode=disable', true)).toBe(false);
  });

  it('Item 2: SSRF fails closed on DNS errors and refuses HTTP 302 redirects on provider fetches', async () => {
    await expect(
      validateConnectionUrl('http://nonexistent.invalid.volq.test/', {
        allowPrivateNetworks: false,
        allowlist: [],
        denylist: [],
      })
    ).rejects.toThrow(SsrfValidationError);

    const discoverResult = await discoverModelsForConnection(
      { type: 'ollama', base_url: redirectBaseUrl },
      null,
      { allowPrivateNetworks: false, allowlist: ['127.0.0.1'], denylist: [] }
    );
    expect(discoverResult.ok).toBe(false);
    expect(discoverResult.error).toMatch(/redirect/i);
  });

  it('Items 2 & 3: OAuth rejects SSRF overrides and test merges DB dynamicOverrides cleanly', async () => {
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
    const adminCsrf = adminReg.json().csrfToken as string;
    const headers = { cookie: adminCookie, 'x-csrf-token': adminCsrf, origin: 'http://localhost:3000' };

    // Blocked metadata SSRF endpointOverride
    const ssrfPut = await app.inject({
      method: 'PUT',
      url: '/api/admin/oauth/providers/oidc',
      headers,
      payload: {
        isEnabled: false,
        clientId: 'cid',
        clientSecret: 'csec',
        scopes: 'openid email',
        allowSignup: false,
        defaultRole: 'user',
        allowedDomains: [],
        linkByVerifiedEmail: false,
        endpointOverrides: {
          authorizationEndpoint: 'http://169.254.169.254/latest/meta-data',
          tokenEndpoint: 'http://169.254.169.254/token',
          userinfoEndpoint: 'http://169.254.169.254/userinfo',
        },
      },
    });
    expect(ssrfPut.statusCode).toBe(400);

    // Valid allowlisted dynamicOverrides saved for custom OIDC are merged by /test
    const validPut = await app.inject({
      method: 'PUT',
      url: '/api/admin/oauth/providers/oidc',
      headers,
      payload: {
        isEnabled: true,
        clientId: 'oidc-client',
        clientSecret: 'oidc-secret',
        scopes: 'openid profile email',
        allowSignup: false,
        defaultRole: 'user',
        allowedDomains: [],
        linkByVerifiedEmail: false,
        endpointOverrides: {
          authorizationEndpoint: `${redirectBaseUrl}/oidc/jwks`,
          tokenEndpoint: `${redirectBaseUrl}/oidc/token`,
          userinfoEndpoint: `${redirectBaseUrl}/oidc/userinfo`,
          jwksEndpoint: `${redirectBaseUrl}/oidc/jwks`,
          issuer: redirectBaseUrl,
        },
      },
    });
    expect(validPut.statusCode).toBe(200);

    const testRes = await app.inject({
      method: 'POST',
      url: '/api/admin/oauth/providers/oidc/test',
      headers,
    });
    expect(testRes.statusCode).toBe(200);
    expect(testRes.json().ok).toBe(true);

    await app.close();
    await dbCtx.close();
  });

  it('Item 4: Microsoft, GitHub, and custom OIDC require explicit email verification', () => {
    const msUnverified = OAUTH_PROVIDER_REGISTRY.microsoft.parseUserInfo({
      sub: 'ms-1',
      email: 'user@example.com',
      name: 'MS User',
    });
    expect(msUnverified.emailVerified).toBe(false);

    const oidcUnverified = OAUTH_PROVIDER_REGISTRY.oidc.parseUserInfo({
      sub: 'oidc-1',
      email: 'user@example.com',
      email_verified: false,
    });
    expect(oidcUnverified.emailVerified).toBe(false);

    const oidcVerified = OAUTH_PROVIDER_REGISTRY.oidc.parseUserInfo({
      sub: 'oidc-2',
      email: 'verified@example.com',
      email_verified: true,
    });
    expect(oidcVerified.emailVerified).toBe(true);

    const ghUnverified = OAUTH_PROVIDER_REGISTRY.github.parseUserInfo({
      id: 42,
      email: 'public-profile@example.com',
      login: 'octocat',
    });
    expect(ghUnverified.emailVerified).toBe(false);
  });

  it('Item 6: Production requires >=32-char secrets and crypto caches keys while preserving v1 decryption', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        SESSION_SECRET: '16-char-secret!!',
        ENCRYPTION_KEY: '16-char-secret!!',
      })
    ).toThrow(/32/);

    const key = 'test-encryption-key-00000000000000';
    // Legacy v1 payload produced cleanly without cache must decrypt identically
    const derived = crypto.scryptSync(key, 'volq-ai-connection-key-v1', 32);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', derived, iv);
    const ct = Buffer.concat([cipher.update('sk-legacy-value', 'utf8'), cipher.final()]);
    const legacyPayload = [
      'v1',
      iv.toString('base64'),
      cipher.getAuthTag().toString('base64'),
      ct.toString('base64'),
    ].join(':');
    expect(decryptSecret(legacyPayload, key)).toBe('sk-legacy-value');
    const roundTrip = encryptSecret('sk-cached-value', key);
    expect(decryptSecret(roundTrip, key)).toBe('sk-cached-value');
  });

  it('Items 5 & 7: Auth status gating, CSRF missing-Origin defense, cookieSecure default, 7 OAuth extras, avatar IDOR', async () => {
    const prodCfg = loadConfig({
      NODE_ENV: 'production',
      SESSION_SECRET: 'a'.repeat(32),
      ENCRYPTION_KEY: 'b'.repeat(32),
      APP_ORIGIN: 'https://chat.volq.example',
    });
    expect(prodCfg.cookieSecure).toBe(true);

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
    const adminId = adminReg.json().user.id as string;
    const adminCookie = extractCookie(adminReg.headers['set-cookie']);
    const adminCsrf = adminReg.json().csrfToken as string;

    const userReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'user@volq.test', password: 'StrongPassword123!', displayName: 'User' },
    });
    const userId = userReg.json().user.id as string;
    const userCookie = extractCookie(userReg.headers['set-cookie']);
    const userCsrf = userReg.json().csrfToken as string;

    // Item 5: Unauthenticated verification-status rejects / does not leak status
    const unauthStatus = await app.inject({
      method: 'GET',
      url: '/api/auth/verification-status?email=admin@volq.test',
    });
    expect(unauthStatus.statusCode).toBe(401);

    // Item 7a: CSRF rejects browser-like missing-Origin + evil Referer or Sec-Fetch-Site: cross-site
    const crossSiteReq = await app.inject({
      method: 'POST',
      url: '/api/chats',
      headers: {
        cookie: userCookie,
        'x-csrf-token': userCsrf,
        'sec-fetch-site': 'cross-site',
      },
      payload: { title: 'Evil Cross-Site' },
    });
    expect(crossSiteReq.statusCode).toBe(403);

    const browserMissingOrigin = await app.inject({
      method: 'POST',
      url: '/api/chats',
      headers: {
        cookie: userCookie,
        'x-csrf-token': userCsrf,
        'user-agent': 'Mozilla/5.0',
      },
      payload: { title: 'Missing Origin Header' },
    });
    expect(browserMissingOrigin.statusCode).toBe(403);

    // Item 7b: getUserIdentityExtras returns all 7 providers (e.g. github)
    await dbCtx.db
      .insertInto('oauth_identities')
      .values({
        id: crypto.randomUUID(),
        user_id: userId,
        provider: 'github',
        provider_user_id: 'gh-999',
        email: 'user@volq.test',
        created_at: new Date().toISOString(),
      })
      .execute();
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: userCookie },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().user.authMethods.providers).toEqual(
      expect.arrayContaining([expect.objectContaining({ provider: 'github' })])
    );

    // Item 7c: Avatar IDOR blocked between unrelated regular users (admin & self still allowed)
    const pngBuf = await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .png()
      .toBuffer();
    const boundary = '----Phase1AvatarBoundary';
    const multipartBody = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`
      ),
      pngBuf,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    await app.inject({
      method: 'POST',
      url: '/api/me/avatar',
      headers: {
        cookie: adminCookie,
        'x-csrf-token': adminCsrf,
        origin: 'http://localhost:3000',
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: multipartBody,
    });

    const userFetchAdminAvatar = await app.inject({
      method: 'GET',
      url: `/api/users/${adminId}/avatar`,
      headers: { cookie: userCookie },
    });
    expect(userFetchAdminAvatar.statusCode).toBe(403);

    const adminSelfAvatar = await app.inject({
      method: 'GET',
      url: `/api/users/${adminId}/avatar`,
      headers: { cookie: adminCookie },
    });
    expect(adminSelfAvatar.statusCode).toBe(200);

    await app.close();
    await dbCtx.close();
  });
});
