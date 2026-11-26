import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import { createDatabase } from '../db/index.js';
import { cloneDefaultHomepageConfig } from '../lib/homepageConfig.js';

function extractCookie(setCookieHeader: string | string[] | undefined): string {
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  if (!first) return '';
  return first.split(';')[0] ?? '';
}

function buildMultipart(
  filename: string,
  mimeType: string,
  content: Buffer
): { payload: Buffer; contentType: string } {
  const boundary = '----volqhomepageboundary';
  const header = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  return {
    payload: Buffer.concat([header, content, footer]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

// 1x1 transparent PNG
const MINI_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

describe('Homepage & White-Label Studio routes', () => {
  it('enforces RBAC + CSRF, saves/reads/resets config, and sanitizes <= 512 KB asset uploads', async () => {
    const dbCtx = await createDatabase(':memory:');
    const config = loadConfig({
      NODE_ENV: 'test',
      SESSION_SECRET: 'test-session-secret-00000000000000',
      ENCRYPTION_KEY: 'test-encryption-key-00000000000000',
    });

    const { app } = await buildApp({ dbCtx, config, logger: false });

    const adminReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'admin@volq.local', password: 'StrongPassword123', displayName: 'Admin' },
    });
    const adminCookie = extractCookie(adminReg.headers['set-cookie']);
    const adminCsrf = adminReg.json().csrfToken as string;

    const userReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'user@volq.local', password: 'StrongPassword123', displayName: 'User' },
    });
    const userCookie = extractCookie(userReg.headers['set-cookie']);
    const userCsrf = userReg.json().csrfToken as string;

    // 1. Unauthenticated / non-admin RBAC checks
    const unauthPut = await app.inject({
      method: 'PUT',
      url: '/api/admin/homepage-config',
      payload: cloneDefaultHomepageConfig(),
    });
    expect(unauthPut.statusCode).toBe(401);

    const nonAdminGet = await app.inject({
      method: 'GET',
      url: '/api/admin/homepage-config',
      headers: { cookie: userCookie },
    });
    expect(nonAdminGet.statusCode).toBe(403);

    const nonAdminPut = await app.inject({
      method: 'PUT',
      url: '/api/admin/homepage-config',
      headers: { cookie: userCookie, 'x-csrf-token': userCsrf },
      payload: cloneDefaultHomepageConfig(),
    });
    expect(nonAdminPut.statusCode).toBe(403);

    const noCsrfPut = await app.inject({
      method: 'PUT',
      url: '/api/admin/homepage-config',
      headers: { cookie: adminCookie },
      payload: cloneDefaultHomepageConfig(),
    });
    expect(noCsrfPut.statusCode).toBe(403);

    // 2. Public config returns defaults & ETag (supports 304 Not Modified)
    const initialPublic = await app.inject({
      method: 'GET',
      url: '/api/public/homepage-config',
    });
    expect(initialPublic.statusCode).toBe(200);
    const initialEtag = initialPublic.headers.etag as string;
    expect(initialEtag).toBeTruthy();
    expect(initialPublic.json().config.brand.appName).toBe('VOLQ AI');

    const cachedPublic = await app.inject({
      method: 'GET',
      url: '/api/public/homepage-config',
      headers: { 'if-none-match': initialEtag },
    });
    expect(cachedPublic.statusCode).toBe(304);

    // 3. Reject dangerous URLs with 400
    const badCfg = cloneDefaultHomepageConfig();
    badCfg.hero.badge.href = 'javascript:alert(1)';
    const badSave = await app.inject({
      method: 'PUT',
      url: '/api/admin/homepage-config',
      headers: { cookie: adminCookie, 'x-csrf-token': adminCsrf },
      payload: badCfg,
    });
    expect(badSave.statusCode).toBe(400);

    // 4. Valid save persists and invalidates ETag
    const customCfg = cloneDefaultHomepageConfig();
    customCfg.brand.appName = 'Acme Workspace';
    customCfg.hero.headline = 'Private AI for Acme';
    customCfg.hero.ctaButtons[0]!.hidden = true;
    const validSave = await app.inject({
      method: 'PUT',
      url: '/api/admin/homepage-config',
      headers: { cookie: adminCookie, 'x-csrf-token': adminCsrf },
      payload: customCfg,
    });
    expect(validSave.statusCode).toBe(200);
    expect(validSave.json().config.brand.appName).toBe('Acme Workspace');

    const updatedPublic = await app.inject({
      method: 'GET',
      url: '/api/public/homepage-config',
    });
    expect(updatedPublic.statusCode).toBe(200);
    expect(updatedPublic.json().config.brand.appName).toBe('Acme Workspace');
    expect(updatedPublic.headers.etag).not.toBe(initialEtag);

    // 5. Asset upload: rejects > 512 KB, rejects bogus file bytes, sanitizes SVG, serves PNG
    const oversized = buildMultipart('big.png', 'image/png', Buffer.alloc(600 * 1024, 1));
    const oversizedRes = await app.inject({
      method: 'POST',
      url: '/api/admin/homepage-config/assets/logo',
      headers: {
        cookie: adminCookie,
        'x-csrf-token': adminCsrf,
        'content-type': oversized.contentType,
      },
      payload: oversized.payload,
    });
    expect([400, 413]).toContain(oversizedRes.statusCode);

    const bogus = buildMultipart('evil.png', 'image/png', Buffer.from('MZ\x90\x00not-a-png'));
    const bogusRes = await app.inject({
      method: 'POST',
      url: '/api/admin/homepage-config/assets/logo',
      headers: {
        cookie: adminCookie,
        'x-csrf-token': adminCsrf,
        'content-type': bogus.contentType,
      },
      payload: bogus.payload,
    });
    expect(bogusRes.statusCode).toBe(400);

    const dirtySvg = buildMultipart(
      'logo.svg',
      'image/svg+xml',
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><circle cx="12" cy="12" r="8"/></svg>')
    );
    const svgUploadRes = await app.inject({
      method: 'POST',
      url: '/api/admin/homepage-config/assets/logo',
      headers: {
        cookie: adminCookie,
        'x-csrf-token': adminCsrf,
        'content-type': dirtySvg.contentType,
      },
      payload: dirtySvg.payload,
    });
    expect(svgUploadRes.statusCode).toBe(200);
    const logoAssetUrl = svgUploadRes.json().url as string;
    expect(logoAssetUrl).toContain('/api/public/homepage-assets/logo');

    const servedSvg = await app.inject({ method: 'GET', url: logoAssetUrl });
    expect(servedSvg.statusCode).toBe(200);
    expect(servedSvg.headers['x-content-type-options']).toBe('nosniff');
    expect(servedSvg.headers['content-security-policy']).toContain("default-src 'none'");
    expect(servedSvg.body.toLowerCase()).not.toContain('<script');
    expect(servedSvg.body.toLowerCase()).not.toContain('onload');

    const pngUpload = buildMultipart('hero.png', 'image/png', MINI_PNG);
    const heroBgRes = await app.inject({
      method: 'POST',
      url: '/api/admin/homepage-config/assets/heroBg',
      headers: {
        cookie: adminCookie,
        'x-csrf-token': adminCsrf,
        'content-type': pngUpload.contentType,
      },
      payload: pngUpload.payload,
    });
    expect(heroBgRes.statusCode).toBe(200);
    expect(heroBgRes.json().config.hero.backgroundMode).toBe('upload');

    // 6. Reset clears assets and restores defaults
    const resetRes = await app.inject({
      method: 'POST',
      url: '/api/admin/homepage-config/reset',
      headers: { cookie: adminCookie, 'x-csrf-token': adminCsrf },
    });
    expect(resetRes.statusCode).toBe(200);
    expect(resetRes.json().config.brand.appName).toBe('VOLQ AI');

    const clearedAsset = await app.inject({ method: 'GET', url: '/api/public/homepage-assets/logo' });
    expect(clearedAsset.statusCode).toBe(404);

    await dbCtx.close();
  });
});
