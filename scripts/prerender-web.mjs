import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const webRoot = path.join(repoRoot, 'apps/web');
const distDir = path.join(webRoot, 'dist');
const ssrOutDir = path.join(webRoot, 'dist-ssr');

function escapeAttr(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceOrInsertHeadMeta(html, attr, key, content) {
  const escaped = escapeAttr(content);
  const regex = new RegExp(`<meta\\s+[^>]*${attr}="${key}"[^>]*>`, 'i');
  const tag = `<meta ${attr}="${key}" content="${escaped}" />`;
  if (regex.test(html)) {
    return html.replace(regex, tag);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

function replaceOrRemoveCanonical(html, canonicalHref) {
  const regex = /<link\s+[^>]*rel="canonical"[^>]*>\s*/i;
  if (!canonicalHref) {
    return html.replace(regex, '');
  }
  const tag = `<link rel="canonical" href="${escapeAttr(canonicalHref)}" />`;
  if (regex.test(html)) {
    return html.replace(regex, `${tag}\n    `);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

function injectJsonLd(html, jsonLd) {
  const existingRegex = /\s*<script\s+type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi;
  let cleaned = html.replace(existingRegex, '');
  if (!jsonLd) return cleaned;
  // Safe serialization against </script> breakout
  const serialized = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
  const scriptTag = `\n    <script type="application/ld+json">${serialized}</script>`;
  return cleaned.replace('</head>', `${scriptTag}\n  </head>`);
}

function buildRouteDocument(templateHtml, routeOutput) {
  const { html: bodyHtml, meta, jsonLd } = routeOutput;

  let doc = templateHtml.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtml(meta.title)}</title>`
  );

  doc = replaceOrInsertHeadMeta(doc, 'name', 'description', meta.description);
  doc = replaceOrInsertHeadMeta(doc, 'name', 'robots', meta.robots);
  doc = replaceOrInsertHeadMeta(doc, 'property', 'og:site_name', 'VOLQ AI');
  doc = replaceOrInsertHeadMeta(doc, 'property', 'og:type', meta.ogType);
  doc = replaceOrInsertHeadMeta(doc, 'property', 'og:title', meta.title);
  doc = replaceOrInsertHeadMeta(doc, 'property', 'og:description', meta.description);
  doc = replaceOrInsertHeadMeta(
    doc,
    'property',
    'og:url',
    meta.canonical ?? `https://volqai.app${meta.path}`
  );
  doc = replaceOrInsertHeadMeta(doc, 'property', 'og:image', meta.ogImage);
  doc = replaceOrInsertHeadMeta(doc, 'property', 'og:image:width', '1200');
  doc = replaceOrInsertHeadMeta(doc, 'property', 'og:image:height', '630');
  doc = replaceOrInsertHeadMeta(doc, 'property', 'og:image:alt', meta.ogImageAlt);
  doc = replaceOrInsertHeadMeta(doc, 'name', 'twitter:card', 'summary_large_image');
  doc = replaceOrInsertHeadMeta(doc, 'name', 'twitter:title', meta.title);
  doc = replaceOrInsertHeadMeta(doc, 'name', 'twitter:description', meta.description);
  doc = replaceOrInsertHeadMeta(doc, 'name', 'twitter:image', meta.ogImage);
  doc = replaceOrRemoveCanonical(doc, meta.canonical);
  doc = injectJsonLd(doc, jsonLd);

  // Inject pre-rendered markup directly into <div id="root">...</div>
  if (!/<div id="root"><\/div>/i.test(doc)) {
    throw new Error('Built template HTML is missing empty <div id="root"></div> placeholder');
  }
  doc = doc.replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div>`);
  return doc;
}

async function main() {
  const templatePath = path.join(distDir, 'index.html');
  if (!fs.existsSync(templatePath)) {
    throw new Error('apps/web/dist/index.html missing — run vite build before prerender.');
  }
  const templateHtml = fs.readFileSync(templatePath, 'utf8');

  fs.rmSync(ssrOutDir, { recursive: true, force: true });
  execSync('npx vite build --ssr src/entry-prerender.tsx --outDir dist-ssr', {
    cwd: webRoot,
    stdio: 'inherit',
  });

  const ssrEntryPath = path.join(ssrOutDir, 'entry-prerender.js');
  const ssrMod = await import(pathToFileURL(ssrEntryPath).href);

  const routes = [
    { urlPath: '/', outRel: 'index.html' },
    { urlPath: '/about', outRel: 'about/index.html' },
    { urlPath: '/docs', outRel: 'docs/index.html' },
    { urlPath: '/login', outRel: 'login/index.html' },
    { urlPath: '/404', outRel: '404.html' },
  ];

  // Preserve an un-prerendered copy of the raw shell? No — our staticServe & nginx
  // can serve index.html or per-route files, and authenticated routes switch cleanly after hydration.
  for (const route of routes) {
    const rendered = ssrMod.renderPublicRoute(route.urlPath);
    const outHtml = buildRouteDocument(templateHtml, rendered);
    const outPath = path.join(distDir, route.outRel);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, outHtml, 'utf8');
    console.log(`[prerender] Emitted ${route.outRel} (${route.urlPath})`);
  }

  fs.rmSync(ssrOutDir, { recursive: true, force: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
