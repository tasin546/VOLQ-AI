import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import {
  type BrandingSettings,
  type DatabaseContext,
  DEFAULT_BRANDING,
  getSetting,
} from '../db/index.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const PRERENDERED_ROUTE_FILES: Record<string, { relFile: string; xRobotsTag?: string }> = {
  '/': { relFile: 'index.html' },
  '/about': { relFile: 'about/index.html' },
  '/docs': { relFile: 'docs/index.html' },
  '/login': { relFile: 'login/index.html', xRobotsTag: 'noindex, follow' },
};

const KNOWN_PRIVATE_SPA_PREFIXES = [
  '/welcome',
  '/register',
  '/check-inbox',
  '/verify-email',
  '/compare',
  '/prompts',
  '/models',
  '/settings',
  '/admin',
  '/share',
];

function isKnownPrivateSpaRoute(pathname: string): boolean {
  return KNOWN_PRIVATE_SPA_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function applyCustomBrandTitle(html: string, siteName: string): string {
  if (!siteName || siteName === DEFAULT_BRANDING.siteName) {
    return html;
  }
  return html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(siteName)}</title>`);
}

export function registerStaticWebRoutes(
  app: FastifyInstance,
  ctx: DatabaseContext,
  webDistDir: string
): void {
  const distRoot = path.resolve(webDistDir);
  const indexPath = path.join(distRoot, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return;
  }

  const htmlCache = new Map<string, string>();
  const readHtmlCached = (relFile: string): string | null => {
    const cached = htmlCache.get(relFile);
    if (cached !== undefined) return cached;
    const full = path.join(distRoot, relFile);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
    const content = fs.readFileSync(full, 'utf8');
    htmlCache.set(relFile, content);
    return content;
  };

  app.setNotFoundHandler(async (req, reply) => {
    const rawPath = req.url.split('?')[0] ?? '/';
    const normalizedPath = rawPath === '/' ? '/' : rawPath.replace(/\/+$/, '') || '/';

    if (
      normalizedPath.startsWith('/api/') ||
      normalizedPath === '/api' ||
      normalizedPath === '/healthz' ||
      normalizedPath === '/manifest.webmanifest'
    ) {
      return reply.code(404).send({ error: 'Not found' });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return reply.code(404).send({ error: 'Not found' });
    }

    // Check pre-rendered HTML routes first (/, /about, /docs, /login)
    const routeSpec = PRERENDERED_ROUTE_FILES[normalizedPath];
    if (routeSpec) {
      const routeHtml = readHtmlCached(routeSpec.relFile) ?? readHtmlCached('index.html');
      if (routeHtml) {
        const branding = await getSetting<BrandingSettings>(ctx.db, 'branding', DEFAULT_BRANDING);
        const html = applyCustomBrandTitle(routeHtml, branding.siteName);
        if (routeSpec.xRobotsTag) {
          reply.header('X-Robots-Tag', routeSpec.xRobotsTag);
        }
        reply.header('Content-Type', 'text/html; charset=utf-8');
        reply.header('Cache-Control', 'no-cache');
        return reply.code(200).send(html);
      }
    }

    // Direct static asset lookup (assets/*, robots.txt, sitemap.xml, PNG icons, og-image.png)
    const cleanRel = normalizedPath.replace(/^\/+/, '');
    if (cleanRel) {
      const candidate = path.resolve(distRoot, cleanRel);
      if (
        candidate.startsWith(distRoot + path.sep) &&
        fs.existsSync(candidate) &&
        fs.statSync(candidate).isFile()
      ) {
        const ext = path.extname(candidate).toLowerCase();
        reply.header('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
        if (cleanRel.startsWith('assets/')) {
          reply.header('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (ext === '.png' || ext === '.webp' || ext === '.avif' || ext === '.ico') {
          reply.header('Cache-Control', 'public, max-age=3600');
        } else {
          reply.header('Cache-Control', 'no-cache');
        }
        return reply.send(fs.createReadStream(candidate));
      }
    }

    // Known client-side authenticated/transient SPA routes get 200 shell + X-Robots-Tag: noindex
    if (isKnownPrivateSpaRoute(normalizedPath)) {
      const spaHtml = readHtmlCached('index.html');
      if (spaHtml) {
        const branding = await getSetting<BrandingSettings>(ctx.db, 'branding', DEFAULT_BRANDING);
        reply.header('X-Robots-Tag', 'noindex, nofollow');
        reply.header('Content-Type', 'text/html; charset=utf-8');
        reply.header('Cache-Control', 'no-cache');
        return reply.code(200).send(applyCustomBrandTitle(spaHtml, branding.siteName));
      }
    }

    // Unknown paths return genuine HTTP 404 with static 404.html
    const notFoundHtml =
      readHtmlCached('404.html') ??
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>404 Not Found - VOLQ AI</title></head><body><h1>404 - Page Not Found</h1><p><a href="/">Back to VOLQ AI</a></p></body></html>';
    reply.header('X-Robots-Tag', 'noindex, nofollow');
    reply.header('Content-Type', 'text/html; charset=utf-8');
    reply.header('Cache-Control', 'no-cache');
    return reply.code(404).send(notFoundHtml);
  });
}
