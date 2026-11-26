export const SITE_ORIGIN = 'https://volqai.app';
export const SITE_NAME = 'VOLQ AI';
export const GITHUB_REPO_URL = 'https://github.com/tasin546/VOLQ-AI';

export type PublicRoutePath = '/' | '/about' | '/docs' | '/login';

export interface RouteSeoMeta {
  path: string;
  title: string;
  description: string;
  canonical: string | null;
  robots: string;
  ogType: 'website';
  ogImage: string;
  ogImageAlt: string;
  includeJsonLd?: boolean;
}

export const HOME_TITLE = 'VOLQ AI: Chat, Code & Run Local or API Models';
export const HOME_DESCRIPTION =
  'VOLQ AI is a free, open-source AI workspace for Ollama and OpenAI-compatible models. Chat, code, and keep your data under your control.';

export const PUBLIC_ROUTE_META: Record<PublicRoutePath, RouteSeoMeta> = {
  '/': {
    path: '/',
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    canonical: `${SITE_ORIGIN}/`,
    robots: 'index, follow',
    ogType: 'website',
    ogImage: `${SITE_ORIGIN}/og-image.png`,
    ogImageAlt: 'VOLQ AI open-source self-hosted AI workspace overview',
    includeJsonLd: true,
  },
  '/about': {
    path: '/about',
    title: 'About VOLQ AI — Open-Source Self-Hosted AI Workspace',
    description:
      'MIT-licensed AI chat workspace with zero telemetry, AES-256-GCM key encryption, and SQLite or PostgreSQL storage.',
    canonical: `${SITE_ORIGIN}/about`,
    robots: 'index, follow',
    ogType: 'website',
    ogImage: `${SITE_ORIGIN}/og-image.png`,
    ogImageAlt: 'About VOLQ AI self-hosted architecture and privacy design',
  },
  '/docs': {
    path: '/docs',
    title: 'VOLQ AI Docs — Ollama & OpenAI-Compatible Setup',
    description:
      'Setup guide for connecting Ollama, adding OpenAI-compatible API keys, uploading Knowledge Base documents, and deploying VOLQ AI.',
    canonical: `${SITE_ORIGIN}/docs`,
    robots: 'index, follow',
    ogType: 'website',
    ogImage: `${SITE_ORIGIN}/og-image.png`,
    ogImageAlt: 'VOLQ AI documentation for Ollama and API setup',
  },
  '/login': {
    path: '/login',
    title: 'Sign In — VOLQ AI',
    description: 'Sign in or create an account to access your self-hosted VOLQ AI workspace.',
    canonical: `${SITE_ORIGIN}/login`,
    robots: 'noindex, follow',
    ogType: 'website',
    ogImage: `${SITE_ORIGIN}/og-image.png`,
    ogImageAlt: 'VOLQ AI workspace sign in',
  },
};

export const NOT_FOUND_META: RouteSeoMeta = {
  path: '/404',
  title: 'Page Not Found — VOLQ AI',
  description: 'The requested page could not be found on VOLQ AI.',
  canonical: null,
  robots: 'noindex, nofollow',
  ogType: 'website',
  ogImage: `${SITE_ORIGIN}/og-image.png`,
  ogImageAlt: 'VOLQ AI',
};

export function normalizePublicPath(pathname: string): string {
  const clean = pathname.split('?')[0]?.split('#')[0] ?? '/';
  if (clean === '/' || clean === '') return '/';
  return clean.replace(/\/+$/, '') || '/';
}

export function getRouteSeoMeta(pathname: string, isAuthenticated = false): RouteSeoMeta {
  const normalized = normalizePublicPath(pathname);
  if (isAuthenticated) {
    return {
      path: normalized,
      title: SITE_NAME,
      description: HOME_DESCRIPTION,
      canonical: null,
      robots: 'noindex, nofollow',
      ogType: 'website',
      ogImage: `${SITE_ORIGIN}/og-image.png`,
      ogImageAlt: SITE_NAME,
    };
  }

  if (normalized in PUBLIC_ROUTE_META) {
    return PUBLIC_ROUTE_META[normalized as PublicRoutePath];
  }

  if (normalized === '/register' || normalized === '/welcome') {
    const base = normalized === '/welcome' ? PUBLIC_ROUTE_META['/'] : PUBLIC_ROUTE_META['/login'];
    return {
      ...base,
      robots: 'noindex, follow',
    };
  }

  return {
    path: normalized,
    title: SITE_NAME,
    description: HOME_DESCRIPTION,
    canonical: null,
    robots: 'noindex, nofollow',
    ogType: 'website',
    ogImage: `${SITE_ORIGIN}/og-image.png`,
    ogImageAlt: SITE_NAME,
  };
}

export function buildHomeJsonLdGraph(appVersion = '1.0.0'): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: SITE_NAME,
        url: `${SITE_ORIGIN}/`,
        logo: `${SITE_ORIGIN}/icon-512.png`,
        sameAs: [GITHUB_REPO_URL],
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        name: SITE_NAME,
        alternateName: ['volqai', 'VOLQ'],
        url: `${SITE_ORIGIN}/`,
        publisher: {
          '@id': `${SITE_ORIGIN}/#organization`,
        },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_ORIGIN}/#software`,
        name: SITE_NAME,
        url: `${SITE_ORIGIN}/`,
        description: HOME_DESCRIPTION,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Linux, macOS, Windows, Docker, Web',
        softwareVersion: appVersion,
        license: 'https://opensource.org/licenses/MIT',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        sameAs: GITHUB_REPO_URL,
        logo: `${SITE_ORIGIN}/icon-512.png`,
        screenshot: `${SITE_ORIGIN}/og-image.png`,
      },
    ],
  };
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function syncCanonicalLink(href: string | null): void {
  if (typeof document === 'undefined') return;
  const existing = document.head.querySelector('link[rel="canonical"]');
  if (!href) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('href', href);
  } else {
    const link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    link.setAttribute('href', href);
    document.head.appendChild(link);
  }
}

export function applyDocumentSeo(
  pathname: string,
  isAuthenticated: boolean,
  overrides?: {
    appName?: string;
    tagline?: string;
    metaDescription?: string;
    activeChatTitle?: string | null;
  }
): void {
  if (typeof document === 'undefined') return;
  const meta = getRouteSeoMeta(pathname, isAuthenticated);
  const customAppName = overrides?.appName?.trim();
  const siteName = customAppName || SITE_NAME;

  let nextTitle = meta.title;
  if (isAuthenticated) {
    nextTitle = overrides?.activeChatTitle
      ? `${overrides.activeChatTitle} - ${siteName}`
      : siteName;
  } else if (meta.path === '/') {
    if (
      (customAppName && customAppName !== SITE_NAME) ||
      (overrides?.tagline?.trim() && overrides.tagline.trim() !== 'Chat, Code & Run Local or API Models')
    ) {
      nextTitle = overrides?.tagline?.trim()
        ? `${siteName}: ${overrides.tagline.trim()}`
        : siteName;
    }
  } else if (customAppName && customAppName !== SITE_NAME) {
    nextTitle = meta.title.replace(/VOLQ AI/g, customAppName);
  }

  const nextDescription =
    !isAuthenticated && meta.path === '/' && overrides?.metaDescription?.trim()
      ? overrides.metaDescription.trim()
      : meta.description;

  document.title = nextTitle;
  upsertMetaTag('name', 'description', nextDescription);
  upsertMetaTag('name', 'robots', meta.robots);
  upsertMetaTag('property', 'og:site_name', siteName);
  upsertMetaTag('property', 'og:title', nextTitle);
  upsertMetaTag('property', 'og:description', nextDescription);
  upsertMetaTag('property', 'og:url', meta.canonical ?? `${SITE_ORIGIN}${meta.path}`);
  upsertMetaTag('name', 'twitter:title', nextTitle);
  upsertMetaTag('name', 'twitter:description', nextDescription);
  syncCanonicalLink(meta.canonical);
}
