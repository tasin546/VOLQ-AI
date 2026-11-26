import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const distDir = path.join(repoRoot, 'apps/web/dist');

const REQUIRED_ROUTES = [
  { routePath: '/', relFile: 'index.html', expectCanonical: 'https://volqai.app/', expectJsonLd: true, expectRobots: 'index, follow' },
  { routePath: '/about', relFile: 'about/index.html', expectCanonical: 'https://volqai.app/about', expectJsonLd: false, expectRobots: 'index, follow' },
  { routePath: '/docs', relFile: 'docs/index.html', expectCanonical: 'https://volqai.app/docs', expectJsonLd: false, expectRobots: 'index, follow' },
  { routePath: '/login', relFile: 'login/index.html', expectCanonical: 'https://volqai.app/login', expectJsonLd: false, expectRobots: 'noindex, follow' },
];

const errors = [];
function fail(msg) {
  errors.push(msg);
}

for (const asset of ['robots.txt', 'sitemap.xml', 'og-image.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', '404.html']) {
  const full = path.join(distDir, asset);
  if (!fs.existsSync(full)) {
    fail(`Missing required dist asset: ${asset}`);
  }
}

for (const page of REQUIRED_ROUTES) {
  const fullPath = path.join(distDir, page.relFile);
  if (!fs.existsSync(fullPath)) {
    fail(`Missing pre-rendered page for ${page.routePath}: ${page.relFile}`);
    continue;
  }

  const html = fs.readFileSync(fullPath, 'utf8');
  if (!/<html[^>]*lang="en"/i.test(html)) {
    fail(`${page.relFile}: missing <html lang="en">`);
  }

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  if (!titleMatch || !titleMatch[1].trim()) {
    fail(`${page.relFile}: missing non-empty <title>`);
  }

  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  if (!descMatch || !descMatch[1].trim()) {
    fail(`${page.relFile}: missing non-empty <meta name="description">`);
  }

  const canonicalMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
  if (!canonicalMatch || canonicalMatch[1] !== page.expectCanonical) {
    fail(`${page.relFile}: expected canonical "${page.expectCanonical}", found "${canonicalMatch?.[1] ?? 'none'}"`);
  }

  const robotsMatch = html.match(/<meta\s+name="robots"\s+content="([^"]+)"/i);
  if (!robotsMatch || robotsMatch[1] !== page.expectRobots) {
    fail(`${page.relFile}: expected robots "${page.expectRobots}", found "${robotsMatch?.[1] ?? 'none'}"`);
  }

  const visibleHtml = html.replace(/<noscript>[\s\S]*?<\/noscript>/gi, '');
  const h1Matches = visibleHtml.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi) ?? [];
  if (h1Matches.length !== 1) {
    fail(`${page.relFile}: expected exactly 1 semantic <h1> inside rendered HTML, found ${h1Matches.length}`);
  }

  const noscriptMatch = html.match(/<noscript>([\s\S]*?)<\/noscript>/i);
  if (!noscriptMatch || !/<h1\b/i.test(noscriptMatch[1])) {
    fail(`${page.relFile}: <noscript> fallback must include semantic <h1> and navigation links`);
  }

  // Ensure SSR markup actually populated #root (not empty <div id="root"></div>)
  if (/<div id="root"><\/div>/i.test(html)) {
    fail(`${page.relFile}: #root is empty (pre-rendering failed)`);
  }

  // Verify real <a href="..."> links exist to all four routes
  for (const target of ['/', '/about', '/docs', '/login']) {
    const linkPattern = new RegExp(`<a\\b[^>]*href="${target.replace('/', '\\/')}"`, 'i');
    if (!linkPattern.test(html)) {
      fail(`${page.relFile}: missing <a href="${target}"> navigation link`);
    }
  }

  // Verify JSON-LD on Home page
  const ldMatches = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  if (page.expectJsonLd) {
    if (ldMatches.length === 0) {
      fail(`${page.relFile}: missing JSON-LD <script type="application/ld+json">`);
    }
    for (const m of ldMatches) {
      try {
        const parsed = JSON.parse(m[1]);
        const graph = Array.isArray(parsed['@graph']) ? parsed['@graph'] : [];
        const types = new Set(graph.map((node) => node['@type']));
        for (const requiredType of ['Organization', 'WebSite', 'SoftwareApplication']) {
          if (!types.has(requiredType)) {
            fail(`${page.relFile}: JSON-LD @graph missing ${requiredType}`);
          }
        }
        if (JSON.stringify(parsed).includes('aggregateRating')) {
          fail(`${page.relFile}: JSON-LD must not contain aggregateRating`);
        }
      } catch (err) {
        fail(`${page.relFile}: invalid JSON-LD (${err instanceof Error ? err.message : String(err)})`);
      }
    }
  }
}

// Validate 404.html has noindex
const notFoundPath = path.join(distDir, '404.html');
if (fs.existsSync(notFoundPath)) {
  const notFoundHtml = fs.readFileSync(notFoundPath, 'utf8');
  if (!/<meta\s+name="robots"\s+content="noindex,\s*nofollow"/i.test(notFoundHtml)) {
    fail('404.html: missing noindex, nofollow robots directive');
  }
}

// Validate sitemap.xml matches built files and excludes /login
const sitemapPath = path.join(distDir, 'sitemap.xml');
if (fs.existsSync(sitemapPath)) {
  const xml = fs.readFileSync(sitemapPath, 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (locs.length === 0) {
    fail('sitemap.xml has zero <loc> entries');
  }
  for (const loc of locs) {
    if (loc.endsWith('/login')) {
      fail('sitemap.xml must exclude /login');
    }
    const url = new URL(loc);
    const expectedFile =
      url.pathname === '/'
        ? 'index.html'
        : `${url.pathname.replace(/^\/+|\/+$/g, '')}/index.html`;
    if (!fs.existsSync(path.join(distDir, expectedFile))) {
      fail(`sitemap.xml URL ${loc} points to missing built file ${expectedFile}`);
    }
  }
}

if (errors.length > 0) {
  console.error('[seo:check] FAILED:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('[seo:check] Passed all pre-rendered HTML, JSON-LD, asset, and sitemap checks.');
