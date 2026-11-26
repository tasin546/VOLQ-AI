import { fileTypeFromBuffer } from 'file-type';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { DatabaseContext } from '../db/index.js';
import {
  cloneDefaultHomepageConfig,
  computeHomepageEtag,
  getActiveHomepageConfig,
  homepageConfigSchema,
  saveActiveHomepageConfig,
} from '../lib/homepageConfig.js';
import { sanitizeSvg, SvgSanitizationError } from '../lib/svgSanitize.js';
import { makeAuthMiddleware } from '../middleware/auth.js';

const MAX_HOMEPAGE_ASSET_BYTES = 512 * 1024; // 512 KB

const ALLOWED_ASSET_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const assetKindSchema = z.object({
  kind: z.enum(['logo', 'favicon', 'heroBg']),
});

async function validateHomepageAssetBuffer(
  filename: string,
  buffer: Buffer
): Promise<{ mimeType: string; data: Buffer }> {
  if (buffer.length === 0) {
    throw new SvgSanitizationError('Uploaded image is empty');
  }
  if (buffer.length > MAX_HOMEPAGE_ASSET_BYTES) {
    throw new SvgSanitizationError('Image exceeds 512 KB maximum size');
  }

  let detected: Awaited<ReturnType<typeof fileTypeFromBuffer>>;
  try {
    detected = await fileTypeFromBuffer(buffer);
  } catch {
    throw new SvgSanitizationError('Invalid image header');
  }

  if (detected) {
    if (ALLOWED_ASSET_MIMES.has(detected.mime)) {
      return { mimeType: detected.mime, data: buffer };
    }
    if (detected.mime === 'application/xml' || detected.mime === 'text/xml') {
      const sanitized = sanitizeSvg(buffer.toString('utf8'));
      return { mimeType: 'image/svg+xml', data: Buffer.from(sanitized, 'utf8') };
    }
    throw new SvgSanitizationError(`Unsupported image format: ${detected.mime}`);
  }

  const ext = filename.toLowerCase();
  const text = buffer.toString('utf8');
  if (ext.endsWith('.svg') || /<svg[\s>]/i.test(text)) {
    const sanitized = sanitizeSvg(text);
    return { mimeType: 'image/svg+xml', data: Buffer.from(sanitized, 'utf8') };
  }

  throw new SvgSanitizationError(
    'Unsupported image format. Allowed: PNG, WEBP, JPG, SVG (max 512 KB).'
  );
}

export function registerHomepageRoutes(
  app: FastifyInstance,
  ctx: DatabaseContext,
  config: AppConfig
): void {
  const { authenticate, requireAdmin, verifyCsrf } = makeAuthMiddleware(ctx.db, config);

  app.get('/api/public/homepage-config', async (req, reply) => {
    const { config: active, updatedAt } = await getActiveHomepageConfig(ctx.db);
    const etag = computeHomepageEtag(active, updatedAt);

    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, max-age=30, must-revalidate');

    if (req.headers['if-none-match'] === etag) {
      return reply.code(304).send();
    }

    return { config: active, updatedAt };
  });

  app.get('/api/public/homepage-assets/:kind', async (req, reply) => {
    const { kind } = assetKindSchema.parse(req.params);
    const asset = await ctx.db
      .selectFrom('homepage_assets')
      .selectAll()
      .where('id', '=', kind)
      .executeTakeFirst();

    if (!asset) {
      return reply.code(404).send({ error: 'Homepage asset not found' });
    }

    const buf = Buffer.isBuffer(asset.data) ? asset.data : Buffer.from(asset.data);
    reply.header('Content-Type', asset.mime_type);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Cache-Control', 'public, max-age=3600');
    if (asset.mime_type === 'image/svg+xml') {
      reply.header(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; sandbox"
      );
    }
    return reply.send(buf);
  });

  app.get(
    '/api/admin/homepage-config',
    { preHandler: [authenticate, requireAdmin] },
    async (_req, reply) => {
      const { config: active, updatedAt, updatedBy } = await getActiveHomepageConfig(ctx.db);
      reply.header('Cache-Control', 'no-store');
      return { config: active, updatedAt, updatedBy };
    }
  );

  app.put(
    '/api/admin/homepage-config',
    { preHandler: [authenticate, requireAdmin, verifyCsrf] },
    async (req) => {
      const parsed = homepageConfigSchema.parse(req.body);
      const saved = await saveActiveHomepageConfig(ctx.db, parsed, req.auth?.user.id ?? null);
      return saved;
    }
  );

  app.post(
    '/api/admin/homepage-config/reset',
    { preHandler: [authenticate, requireAdmin, verifyCsrf] },
    async (req) => {
      await ctx.db.deleteFrom('homepage_assets').execute();
      const defaults = cloneDefaultHomepageConfig();
      const saved = await saveActiveHomepageConfig(ctx.db, defaults, req.auth?.user.id ?? null);
      return saved;
    }
  );

  app.post(
    '/api/admin/homepage-config/assets/:kind',
    { preHandler: [authenticate, requireAdmin, verifyCsrf] },
    async (req, reply) => {
      const { kind } = assetKindSchema.parse(req.params);
      const part = await req.file({ limits: { fileSize: MAX_HOMEPAGE_ASSET_BYTES } });
      if (!part) {
        return reply.code(400).send({ error: 'No image file provided' });
      }

      const buffer = await part.toBuffer();
      let normalized: { mimeType: string; data: Buffer };
      try {
        normalized = await validateHomepageAssetBuffer(part.filename, buffer);
      } catch (err) {
        if (err instanceof SvgSanitizationError) {
          return reply.code(400).send({ error: err.message });
        }
        throw err;
      }

      const now = new Date().toISOString();
      await ctx.db
        .insertInto('homepage_assets')
        .values({
          id: kind,
          mime_type: normalized.mimeType,
          data: normalized.data,
          updated_at: now,
        })
        .onConflict((oc) =>
          oc.column('id').doUpdateSet({
            mime_type: normalized.mimeType,
            data: normalized.data,
            updated_at: now,
          })
        )
        .execute();

      const { config: current } = await getActiveHomepageConfig(ctx.db);
      const version = Date.now();
      const assetUrl = `/api/public/homepage-assets/${kind}?v=${version}`;

      const next = {
        ...current,
        brand: {
          ...current.brand,
          assetVersion: version,
          ...(kind === 'logo' ? { logoMode: 'upload' as const, logoUrl: assetUrl } : {}),
          ...(kind === 'favicon' ? { faviconUrl: assetUrl } : {}),
        },
        hero: {
          ...current.hero,
          ...(kind === 'heroBg'
            ? { backgroundMode: 'upload' as const, backgroundImageUrl: assetUrl }
            : {}),
        },
      };

      const saved = await saveActiveHomepageConfig(ctx.db, next, req.auth?.user.id ?? null);
      return { url: assetUrl, config: saved.config, updatedAt: saved.updatedAt };
    }
  );
}
