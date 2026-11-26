import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import { createDatabase, DEFAULT_ATTACHMENT_LIMITS } from '../db/index.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

function extractCookie(setCookieHeader: string | string[] | undefined): string {
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  if (!first) return '';
  return first.split(';')[0] ?? '';
}

describe('Phase 4 consistency, notices, docs & shared attachment limits regressions', () => {
  it('Item 24: /api/admin/system version and AboutSection match package.json version dynamically', async () => {
    const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as {
      version: string;
    };
    const serverPkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'apps/server/package.json'), 'utf8')
    ) as { version: string };
    const webPkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'apps/web/package.json'), 'utf8')
    ) as { version: string };

    expect(serverPkg.version).toBe(rootPkg.version);
    expect(webPkg.version).toBe(rootPkg.version);

    const ctx = await createDatabase({
      databasePath: ':memory:',
      logger: { info: () => {}, warn: () => {} },
    });
    const config = loadConfig({
      NODE_ENV: 'test',
      DATABASE_PATH: ':memory:',
      SESSION_SECRET: 'test-session-secret-phase4-consistency',
      ENCRYPTION_KEY: 'test-encryption-secret-phase4-consistency',
    });
    const { app } = await buildApp({ config, dbCtx: ctx, logger: false });
    await app.ready();

    try {
      const regRes = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          displayName: 'Phase4 Admin',
          email: 'phase4-admin@local.test',
          password: 'Phase4Password123!',
        },
      });
      expect(regRes.statusCode).toBe(201);
      const cookie = extractCookie(regRes.headers['set-cookie']);

      const sysRes = await app.inject({
        method: 'GET',
        url: '/api/admin/system',
        headers: { cookie },
      });
      expect(sysRes.statusCode).toBe(200);
      const body = sysRes.json<{ version: string }>();
      expect(body.version).toBe(rootPkg.version);
    } finally {
      await app.close();
      await ctx.close();
    }

    const aboutSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/web/src/components/settings/sections/AboutSection.tsx'),
      'utf8'
    );
    expect(aboutSrc).not.toContain('v0.1.0');
    expect(aboutSrc).toContain('__APP_VERSION__');
  });

  it('Item 25: CONTRIBUTING.md has real repository URL without placeholder and release-check scans it', () => {
    const contrib = fs.readFileSync(path.join(REPO_ROOT, 'CONTRIBUTING.md'), 'utf8');
    expect(contrib).not.toContain('REPLACE_' + 'ME');
    expect(contrib).toContain('https://github.com/tasin546/VOLQ-AI.git');

    const releaseCheck = fs.readFileSync(
      path.join(REPO_ROOT, 'scripts/release-check.mjs'),
      'utf8'
    );
    expect(releaseCheck).toContain("'CONTRIBUTING.md'");
  });

  it('Item 26: THIRD_PARTY_NOTICES.md and its generator use the canonical Unsplash URL matching welcomeCopy.ts', () => {
    const welcomeCopy = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/web/src/lib/welcomeCopy.ts'),
      'utf8'
    );
    const notices = fs.readFileSync(path.join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8');
    const generator = fs.readFileSync(
      path.join(REPO_ROOT, 'scripts/generate-third-party-notices.mjs'),
      'utf8'
    );

    const match = welcomeCopy.match(/WALLPAPER_PHOTO_CREDIT_URL\s*=\s*'([^']+)'/);
    expect(match).not.toBeNull();
    const canonicalUrl = match![1]!;

    expect(notices).toContain(canonicalUrl);
    expect(notices).not.toContain('wndpWTiTv4c');
    expect(generator).toContain(canonicalUrl);
    expect(generator).not.toContain('wndpWTiTv4c');
  });

  it('Item 27: Server DEFAULT_ATTACHMENT_LIMITS, chats.ts, and web shared constants enforce 4 images / 5 MB uniformly', () => {
    expect(DEFAULT_ATTACHMENT_LIMITS.maxImagesPerMessage).toBe(4);
    expect(DEFAULT_ATTACHMENT_LIMITS.maxImageBytes).toBe(5 * 1024 * 1024);

    const chatsSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/server/src/routes/chats.ts'),
      'utf8'
    );
    expect(chatsSrc).toContain('DEFAULT_ATTACHMENT_LIMITS.maxImagesPerMessage');
    expect(chatsSrc).toContain('MAX_IMAGE_BASE64_CHARS');

    const webConstantsPath = path.join(REPO_ROOT, 'apps/web/src/lib/constants.ts');
    expect(fs.existsSync(webConstantsPath)).toBe(true);
    const webConstants = fs.readFileSync(webConstantsPath, 'utf8');
    expect(webConstants).toContain('MAX_IMAGES_PER_MESSAGE = 4');
    expect(webConstants).toContain('MAX_IMAGE_MB = 5');
    expect(webConstants).toContain('MAX_IMAGE_BYTES = MAX_IMAGE_MB * 1024 * 1024');
  });
});
