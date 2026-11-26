import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const publicDir = path.join(repoRoot, 'apps/web/public');
const SITE_ORIGIN = 'https://volqai.app';

fs.mkdirSync(publicDir, { recursive: true });

function renderSquareIconSvg(size) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#111116" />
      <stop offset="100%" stop-color="#050506" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)" />
  <rect x="8" y="8" width="496" height="496" rx="104" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="4" />
  <g transform="translate(48 48) scale(13)">
    <circle cx="15" cy="15" r="9.5" stroke="#F4F4F5" stroke-width="2.4" />
    <path d="M19.5 19.5L26.5 26.5" stroke="#F4F4F5" stroke-width="2.8" stroke-linecap="round" />
    <circle cx="15" cy="15" r="3" fill="#F4F4F5" fill-opacity="0.26" />
  </g>
</svg>`;
}

function renderOgImageSvg() {
  return `<svg width="1200" height="630" viewBox="0 0 1200 630" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="og-bg" x1="0" y1="0" x2="1200" y2="630" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#09090D" />
      <stop offset="55%" stop-color="#050506" />
      <stop offset="100%" stop-color="#0F1016" />
    </linearGradient>
    <radialGradient id="og-glow" cx="80%" cy="22%" r="60%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.09" />
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#og-bg)" />
  <rect width="1200" height="630" fill="url(#og-glow)" />
  <rect x="44" y="44" width="1112" height="542" rx="28" fill="#0B0B10" fill-opacity="0.72" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="2" />

  <g transform="translate(104 114)">
    <rect width="72" height="72" rx="18" fill="#14141A" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="1.5" />
    <g transform="translate(8 8) scale(1.75)">
      <circle cx="15" cy="15" r="9.5" stroke="#F4F4F5" stroke-width="2.4" />
      <path d="M19.5 19.5L26.5 26.5" stroke="#F4F4F5" stroke-width="2.8" stroke-linecap="round" />
      <circle cx="15" cy="15" r="3" fill="#F4F4F5" fill-opacity="0.28" />
    </g>
    <text x="96" y="48" fill="#F4F4F5" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="700" letter-spacing="-0.5">VOLQ AI</text>
  </g>

  <text x="104" y="294" fill="#FAFAFA" font-family="DejaVu Sans, Arial, sans-serif" font-size="60" font-weight="700" letter-spacing="-1.2">Chat, Code &amp; Run Local</text>
  <text x="104" y="366" fill="#FAFAFA" font-family="DejaVu Sans, Arial, sans-serif" font-size="60" font-weight="700" letter-spacing="-1.2">or API Models</text>

  <text x="104" y="434" fill="#A1A1AA" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="400">Free, open-source AI workspace for Ollama &amp; OpenAI-compatible APIs.</text>

  <g transform="translate(104 488)">
    <rect width="196" height="44" rx="22" fill="#18181F" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="1.5" />
    <text x="26" y="28" fill="#E4E4E7" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="600">Zero Telemetry</text>

    <rect x="212" width="230" height="44" rx="22" fill="#18181F" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="1.5" />
    <text x="238" y="28" fill="#E4E4E7" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="600">SQLite &amp; PostgreSQL</text>

    <rect x="458" width="210" height="44" rx="22" fill="#18181F" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="1.5" />
    <text x="484" y="28" fill="#E4E4E7" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="600">MIT Open Source</text>

    <text x="850" y="29" fill="#A1A1AA" font-family="DejaVu Sans Mono, monospace" font-size="20">volqai.app</text>
  </g>
</svg>`;
}

function getGitLastModIso(relPaths) {
  const dates = [];
  for (const rel of relPaths) {
    try {
      const out = execSync(`git log -1 --format=%cI -- "${rel}"`, {
        cwd: repoRoot,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim();
      if (out) dates.push(out);
    } catch {
      // ignore uncommitted file lookup error
    }
  }
  if (dates.length > 0) {
    dates.sort();
    return dates[dates.length - 1];
  }
  const headDate = execSync('git log -1 --format=%cI HEAD', {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
    .toString()
    .trim();
  return headDate;
}

async function main() {
  // Generate PNG icons & OG card directly from crisp vector geometry via sharp
  await sharp(Buffer.from(renderSquareIconSvg(512)))
    .resize(192, 192)
    .png()
    .toFile(path.join(publicDir, 'icon-192.png'));

  await sharp(Buffer.from(renderSquareIconSvg(512)))
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'icon-512.png'));

  await sharp(Buffer.from(renderSquareIconSvg(512)))
    .resize(180, 180)
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));

  await sharp(Buffer.from(renderOgImageSvg()))
    .resize(1200, 630)
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicDir, 'og-image.png'));

  // robots.txt
  const robotsTxt = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt, 'utf8');

  // sitemap.xml — indexable public routes only (/login excluded with noindex,follow)
  const sitemapEntries = [
    {
      loc: `${SITE_ORIGIN}/`,
      sources: ['apps/web/src/pages/LandingPage.tsx', 'apps/web/src/pages/WelcomePage.tsx', 'apps/web/src/lib/welcomeCopy.ts'],
    },
    {
      loc: `${SITE_ORIGIN}/about`,
      sources: ['apps/web/src/pages/AboutPage.tsx', 'README.md'],
    },
    {
      loc: `${SITE_ORIGIN}/docs`,
      sources: ['apps/web/src/pages/DocsPage.tsx', 'README.md'],
    },
  ];

  const urlNodes = sitemapEntries
    .map((entry) => {
      const lastmod = getGitLastModIso(entry.sources);
      return [
        '  <url>',
        `    <loc>${entry.loc}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  const sitemapXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urlNodes,
    '</urlset>',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf8');

  console.log('[seo-assets] Generated PNG icons, og-image.png, robots.txt, and sitemap.xml');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
