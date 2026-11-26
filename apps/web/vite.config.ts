import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const webPkg = JSON.parse(
  fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8')
) as { version?: string };
const APP_VERSION = webPkg.version?.trim() || '1.0.0';

function preloadOutfitFont(): Plugin {
  return {
    name: 'volq-preload-outfit-font',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const outfitLatin = Object.keys(ctx.bundle).find(
          (name) => name.includes('outfit-latin-wght-normal') && name.endsWith('.woff2')
        );
        if (!outfitLatin) return html;
        const tag = `    <link rel="preload" as="font" type="font/woff2" crossorigin href="/${outfitLatin}" />\n`;
        return html.replace('</head>', `${tag}  </head>`);
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), preloadOutfitFont()],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/highlight.js/')) return 'vendor-hljs';
          if (
            id.includes('/react-markdown/') ||
            id.includes('/remark-') ||
            id.includes('/rehype-') ||
            id.includes('/lowlight/') ||
            id.includes('/micromark') ||
            id.includes('/mdast') ||
            id.includes('/hast') ||
            id.includes('/unified/')
          ) {
            return 'vendor-markdown';
          }
          if (id.includes('/framer-motion/')) return 'vendor-motion';
          if (id.includes('/@radix-ui/')) return 'vendor-radix';
          if (id.includes('/lucide-react/')) return 'vendor-icons';
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/react-router') ||
            id.includes('/zustand/')
          ) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 3000,
    host: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/healthz': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/manifest.webmanifest': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/healthz': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/manifest.webmanifest': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});
