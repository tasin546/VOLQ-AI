import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '../App';
import { TooltipProvider } from '../components/ui/Primitives';
import { buildHomeJsonLdGraph, getRouteSeoMeta } from '../lib/seo';

describe('Public SEO metadata, JSON-LD, and SSR output', () => {
  it('provides accurate per-route SEO metadata and excludes private routes from indexing', () => {
    const home = getRouteSeoMeta('/', false);
    expect(home.title).toBe('VOLQ AI: Chat, Code & Run Local or API Models');
    expect(home.description.length).toBeLessThanOrEqual(160);
    expect(home.canonical).toBe('https://volqai.app/');
    expect(home.robots).toBe('index, follow');

    const about = getRouteSeoMeta('/about', false);
    expect(about.title.length).toBeLessThanOrEqual(60);
    expect(about.description.length).toBeLessThanOrEqual(160);
    expect(about.canonical).toBe('https://volqai.app/about');
    expect(about.robots).toBe('index, follow');

    const docs = getRouteSeoMeta('/docs', false);
    expect(docs.title.length).toBeLessThanOrEqual(60);
    expect(docs.description.length).toBeLessThanOrEqual(160);
    expect(docs.canonical).toBe('https://volqai.app/docs');
    expect(docs.robots).toBe('index, follow');

    const login = getRouteSeoMeta('/login', false);
    expect(login.canonical).toBe('https://volqai.app/login');
    expect(login.robots).toBe('noindex, follow');

    const authedChat = getRouteSeoMeta('/', true);
    expect(authedChat.robots).toBe('noindex, nofollow');
    expect(authedChat.canonical).toBeNull();
  });

  it('builds a valid Home JSON-LD @graph without aggregateRating or SearchAction', () => {
    const graphObj = buildHomeJsonLdGraph('1.0.0');
    const serialized = JSON.stringify(graphObj);
    const parsed = JSON.parse(serialized) as { '@graph': Array<{ '@type': string }> };
    const types = parsed['@graph'].map((item) => item['@type']);
    expect(types).toEqual(['Organization', 'WebSite', 'SoftwareApplication']);
    expect(serialized).not.toContain('aggregateRating');
    expect(serialized).not.toContain('SearchAction');
  });

  it('renders real h1, body copy, and <a href> navigation links for /, /about, /docs, /login cleanly via SSR', () => {
    for (const routePath of ['/', '/about', '/docs', '/login']) {
      const html = ReactDOMServer.renderToString(
        <TooltipProvider>
          <StaticRouter location={routePath}>
            <AppRoutes forcePublic />
          </StaticRouter>
        </TooltipProvider>
      );
      expect(html).toMatch(/<h1\b/);
      expect(html).toContain('href="/"');
      expect(html).toContain('href="/about"');
      expect(html).toContain('href="/docs"');
      expect(html).toContain('href="/login"');
    }
  });
});
