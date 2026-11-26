import crypto from 'node:crypto';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import { type DatabaseSchema, DEFAULT_BRANDING, type BrandingSettings, getSetting } from '../db/index.js';

export type HomepageLogoMode = 'default' | 'upload' | 'url' | 'text-only' | 'hidden';
export type HomepageHeroBgMode = 'default' | 'upload' | 'url' | 'surface' | 'hidden';
export type HomepageButtonVariant = 'primary' | 'secondary' | 'ghost';
export type HomepageButtonActionType = 'route' | 'url' | 'prompt';

export interface HomepageNavItem {
  id: string;
  label: string;
  actionType: HomepageButtonActionType;
  target: string;
  variant: HomepageButtonVariant;
  hidden: boolean;
  openInNewTab: boolean;
  isBuiltin?: boolean;
}

export interface HomepageFooterLink {
  id: string;
  label: string;
  href: string;
  openInNewTab: boolean;
  hidden: boolean;
}

export interface HomepageStarterChip {
  id: string;
  label: string;
  prompt: string;
  hidden: boolean;
}

export interface HomepageFeatureCard {
  id: string;
  title: string;
  description: string;
  icon: string;
  hidden: boolean;
}

export interface HomepageConfig {
  version: 1;
  brand: {
    appName: string;
    tagline: string;
    metaDescription: string;
    logoMode: HomepageLogoMode;
    logoUrl: string | null;
    faviconUrl: string | null;
    assetVersion: number;
  };
  header: {
    visible: boolean;
    links: HomepageNavItem[];
  };
  hero: {
    visible: boolean;
    badge: {
      visible: boolean;
      text: string;
      href: string | null;
      openInNewTab: boolean;
    };
    headline: string;
    description: string;
    backgroundMode: HomepageHeroBgMode;
    backgroundImageUrl: string | null;
    ctaButtons: HomepageNavItem[];
    starterPromptsVisible: boolean;
    starterPrompts: HomepageStarterChip[];
  };
  sections: {
    featuresVisible: boolean;
    featuresHeading: string;
    featuresSubheading: string;
    featureCards: HomepageFeatureCard[];
    setupTeaserVisible: boolean;
    setupTeaserTitle: string;
    setupTeaserBody: string;
    setupTeaserCtaLabel: string;
    setupTeaserCtaHref: string;
  };
  footer: {
    visible: boolean;
    copyrightText: string;
    showPoweredBy: boolean;
    links: HomepageFooterLink[];
  };
}

export const ACTIVE_HOMEPAGE_CONFIG_ID = 'active';
export const GITHUB_REPO_URL = 'https://github.com/tasin546/VOLQ-AI';

export const ALLOWED_FEATURE_ICONS = new Set([
  'Cpu',
  'Database',
  'BookOpen',
  'ShieldCheck',
  'KeyRound',
  'Layers',
  'Sparkles',
  'Terminal',
  'Globe',
  'Zap',
  'Code2',
  'HardDrive',
  'Lock',
  'Server',
  'Workflow',
  'MessageSquare',
  'Rocket',
  'Sliders',
  'Compass',
  'Brain',
  'Flame',
  'Bot',
]);

export const DEFAULT_HOMEPAGE_CONFIG: HomepageConfig = {
  version: 1,
  brand: {
    appName: 'VOLQ AI',
    tagline: 'Chat, Code & Run Local or API Models',
    metaDescription:
      'VOLQ AI is a free, open-source AI workspace for Ollama and OpenAI-compatible models. Chat, code, and keep your data under your control.',
    logoMode: 'default',
    logoUrl: null,
    faviconUrl: null,
    assetVersion: 1,
  },
  header: {
    visible: true,
    links: [
      {
        id: 'nav-home',
        label: 'Home',
        actionType: 'route',
        target: '/',
        variant: 'ghost',
        hidden: false,
        openInNewTab: false,
        isBuiltin: true,
      },
      {
        id: 'nav-about',
        label: 'About',
        actionType: 'route',
        target: '/about',
        variant: 'ghost',
        hidden: false,
        openInNewTab: false,
        isBuiltin: true,
      },
      {
        id: 'nav-docs',
        label: 'Docs',
        actionType: 'route',
        target: '/docs',
        variant: 'ghost',
        hidden: false,
        openInNewTab: false,
        isBuiltin: true,
      },
      {
        id: 'nav-signin',
        label: 'Sign in',
        actionType: 'route',
        target: '/login',
        variant: 'ghost',
        hidden: false,
        openInNewTab: false,
        isBuiltin: true,
      },
    ],
  },
  hero: {
    visible: true,
    badge: {
      visible: true,
      text: 'Open-source · Self-hosted · MIT License',
      href: null,
      openInNewTab: false,
    },
    headline: 'VOLQ AI: Chat, Code & Run Local or API Models',
    description:
      'VOLQ AI is a free, open-source AI workspace for Ollama and OpenAI-compatible models. Chat, code, and keep your data under your control.',
    backgroundMode: 'default',
    backgroundImageUrl: null,
    ctaButtons: [
      {
        id: 'cta-open-workspace',
        label: 'Open Workspace',
        actionType: 'route',
        target: '/login?mode=register',
        variant: 'primary',
        hidden: false,
        openInNewTab: false,
        isBuiltin: true,
      },
      {
        id: 'cta-read-docs',
        label: 'Read Setup Docs',
        actionType: 'route',
        target: '/docs',
        variant: 'secondary',
        hidden: false,
        openInNewTab: false,
        isBuiltin: true,
      },
      {
        id: 'cta-github',
        label: 'Source on GitHub',
        actionType: 'url',
        target: GITHUB_REPO_URL,
        variant: 'secondary',
        hidden: false,
        openInNewTab: true,
        isBuiltin: true,
      },
    ],
    starterPromptsVisible: false,
    starterPrompts: [
      {
        id: 'starter-summarize',
        label: 'Summarize a document',
        prompt: 'Summarize the key points, decisions, and open questions from this document.',
        hidden: false,
      },
      {
        id: 'starter-debug',
        label: 'Review & debug code',
        prompt: 'Review this snippet for edge cases, security risks, and performance improvements.',
        hidden: false,
      },
      {
        id: 'starter-architecture',
        label: 'Compare local models',
        prompt: 'Compare lightweight local Ollama models for coding, RAG, and reasoning tasks.',
        hidden: false,
      },
      {
        id: 'starter-spec',
        label: 'Draft technical spec',
        prompt: 'Help me outline an architecture and rollout plan for a self-hosted service.',
        hidden: false,
      },
    ],
  },
  sections: {
    featuresVisible: true,
    featuresHeading: 'Built for private inference on infrastructure you own',
    featuresSubheading:
      'Run locally with embedded SQLite or deploy to Docker and Node.js with PostgreSQL and pgvector.',
    featureCards: [
      {
        id: 'cap-providers',
        icon: 'Cpu',
        title: 'Ollama & OpenAI-Compatible Providers',
        description:
          'Connect local Ollama instances alongside OpenAI, vLLM, LocalAI, or OpenRouter-compatible APIs with real-time streaming and optional free-only filtering when pricing metadata is published.',
        hidden: false,
      },
      {
        id: 'cap-storage',
        icon: 'Database',
        title: 'SQLite Default, PostgreSQL + pgvector Ready',
        description:
          'Starts out of the box with embedded SQLite (WAL mode). Set DATABASE_URL to switch cleanly to PostgreSQL with pgvector semantic embeddings or full-text search fallback.',
        hidden: false,
      },
      {
        id: 'cap-rag',
        icon: 'BookOpen',
        title: 'Knowledge Base (RAG) & Custom Skills',
        description:
          'Upload PDF, Word (.docx), Markdown, or plain-text files into workspace knowledge bases and create reusable system skills—including direct .md skill imports.',
        hidden: false,
      },
      {
        id: 'cap-security',
        icon: 'ShieldCheck',
        title: 'Zero Telemetry & Encrypted Credentials',
        description:
          'No analytics beacons or third-party trackers. Provider API keys are encrypted at rest with AES-256-GCM, passwords use Argon2id, and outbound requests pass SSRF checks.',
        hidden: false,
      },
      {
        id: 'cap-oauth',
        icon: 'KeyRound',
        title: '7-Provider OAuth & Admin Quotas',
        description:
          'Built-in PKCE OAuth support for Google, Discord, GitHub, Microsoft, GitLab, LinkedIn, and OIDC, plus configurable daily, weekly, and monthly message or token limits.',
        hidden: false,
      },
      {
        id: 'cap-themes',
        icon: 'Layers',
        title: 'Responsive Workspace & Three Themes',
        description:
          'Syntax-highlighted Markdown replies, mobile-friendly composer, image attachments with camera capture, and Obsidian, AMOLED pure black, and Frost daylight themes.',
        hidden: false,
      },
    ],
    setupTeaserVisible: false,
    setupTeaserTitle: 'Deploy in minutes on your own stack',
    setupTeaserBody:
      'Start with Docker Compose or Node.js + embedded SQLite, then scale to PostgreSQL and pgvector whenever your team grows.',
    setupTeaserCtaLabel: 'Read Deployment Guide',
    setupTeaserCtaHref: '/docs',
  },
  footer: {
    visible: true,
    copyrightText: 'Free, open-source self-hosted AI workspace released under the MIT License.',
    showPoweredBy: true,
    links: [
      { id: 'footer-home', label: 'Home', href: '/', openInNewTab: false, hidden: false },
      { id: 'footer-about', label: 'About VOLQ AI', href: '/about', openInNewTab: false, hidden: false },
      { id: 'footer-docs', label: 'Setup Docs', href: '/docs', openInNewTab: false, hidden: false },
      {
        id: 'footer-signin',
        label: 'Sign in to workspace',
        href: '/login',
        openInNewTab: false,
        hidden: false,
      },
      {
        id: 'footer-github',
        label: 'GitHub Repository',
        href: GITHUB_REPO_URL,
        openInNewTab: true,
        hidden: false,
      },
    ],
  },
};

function hasControlOrBackslashChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) {
      return true;
    }
  }
  return false;
}

export function sanitizeHomepageUrl(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return null;
  // Reject ASCII control characters or backslashes anywhere in the URL
  if (hasControlOrBackslashChar(trimmed)) return null;

  // Reject scheme confusion before a slash or query
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  return parsed.toString();
}

const safeUrlStringSchema = z
  .string()
  .trim()
  .min(1, 'URL cannot be empty')
  .max(1024, 'URL is too long')
  .refine((val) => sanitizeHomepageUrl(val) !== null, {
    message: 'URL must be a safe relative path (/...) or an http(s):// URL',
  })
  .transform((val) => sanitizeHomepageUrl(val)!);

const nullableSafeUrlSchema = z
  .union([safeUrlStringSchema, z.literal(''), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined || val === null || val === '') return null;
    return sanitizeHomepageUrl(val);
  });

const idSchema = z.string().trim().min(1).max(64);

const homepageNavItemSchema = z
  .object({
    id: idSchema,
    label: z.string().trim().min(1, 'Button label is required').max(60, 'Label max 60 chars'),
    actionType: z.enum(['route', 'url', 'prompt']),
    target: z.string().trim().min(1, 'Target is required').max(500, 'Target max 500 chars'),
    variant: z.enum(['primary', 'secondary', 'ghost']).default('secondary'),
    hidden: z.boolean().default(false),
    openInNewTab: z.boolean().default(false),
    isBuiltin: z.boolean().optional(),
  })
  .superRefine((item, ctx) => {
    if (item.actionType === 'route') {
      const clean = sanitizeHomepageUrl(item.target);
      if (!clean || !clean.startsWith('/')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['target'],
          message: 'Route target must start with /',
        });
      }
    } else if (item.actionType === 'url') {
      const clean = sanitizeHomepageUrl(item.target);
      if (!clean || (!clean.startsWith('https://') && !clean.startsWith('http://'))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['target'],
          message: 'External URL must start with https:// or http://',
        });
      }
    }
  });

const homepageFooterLinkSchema = z.object({
  id: idSchema,
  label: z.string().trim().min(1, 'Footer link label is required').max(60),
  href: safeUrlStringSchema,
  openInNewTab: z.boolean().default(false),
  hidden: z.boolean().default(false),
});

const homepageStarterChipSchema = z.object({
  id: idSchema,
  label: z.string().trim().min(1, 'Chip label is required').max(60),
  prompt: z.string().trim().min(1, 'Chip prompt is required').max(500),
  hidden: z.boolean().default(false),
});

const homepageFeatureCardSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, 'Card title is required').max(90),
  description: z.string().trim().min(1, 'Card description is required').max(400),
  icon: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .transform((icon) => (ALLOWED_FEATURE_ICONS.has(icon) ? icon : 'Sparkles')),
  hidden: z.boolean().default(false),
});

export const homepageConfigSchema = z.object({
  version: z.literal(1).default(1),
  brand: z.object({
    appName: z.string().trim().min(1, 'Application name is required').max(60),
    tagline: z.string().trim().min(1, 'Tagline is required').max(140),
    metaDescription: z.string().trim().max(320),
    logoMode: z.enum(['default', 'upload', 'url', 'text-only', 'hidden']).default('default'),
    logoUrl: nullableSafeUrlSchema,
    faviconUrl: nullableSafeUrlSchema,
    assetVersion: z.number().int().min(1).default(1),
  }),
  header: z.object({
    visible: z.boolean().default(true),
    links: z.array(homepageNavItemSchema).max(6, 'Header can contain at most 6 links'),
  }),
  hero: z.object({
    visible: z.boolean().default(true),
    badge: z.object({
      visible: z.boolean().default(true),
      text: z.string().trim().max(100),
      href: nullableSafeUrlSchema,
      openInNewTab: z.boolean().default(false),
    }),
    headline: z.string().trim().min(1, 'Hero headline is required').max(160),
    description: z.string().trim().max(500),
    backgroundMode: z.enum(['default', 'upload', 'url', 'surface', 'hidden']).default('default'),
    backgroundImageUrl: nullableSafeUrlSchema,
    ctaButtons: z.array(homepageNavItemSchema).max(6, 'Hero can contain at most 6 buttons'),
    starterPromptsVisible: z.boolean().default(false),
    starterPrompts: z
      .array(homepageStarterChipSchema)
      .max(8, 'Starter prompt bar can contain at most 8 chips'),
  }),
  sections: z.object({
    featuresVisible: z.boolean().default(true),
    featuresHeading: z.string().trim().max(140),
    featuresSubheading: z.string().trim().max(280),
    featureCards: z
      .array(homepageFeatureCardSchema)
      .max(12, 'Feature section can contain at most 12 cards'),
    setupTeaserVisible: z.boolean().default(false),
    setupTeaserTitle: z.string().trim().max(120),
    setupTeaserBody: z.string().trim().max(320),
    setupTeaserCtaLabel: z.string().trim().max(60),
    setupTeaserCtaHref: safeUrlStringSchema.default('/docs'),
  }),
  footer: z.object({
    visible: z.boolean().default(true),
    copyrightText: z.string().trim().max(240),
    showPoweredBy: z.boolean().default(true),
    links: z
      .array(homepageFooterLinkSchema)
      .max(12, 'Footer can contain at most 12 links'),
  }),
});

export function cloneDefaultHomepageConfig(): HomepageConfig {
  return structuredClone(DEFAULT_HOMEPAGE_CONFIG);
}

export function normalizeHomepageConfig(raw: unknown): HomepageConfig {
  const parsed = homepageConfigSchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data;
  }
  return cloneDefaultHomepageConfig();
}

export function computeHomepageEtag(config: HomepageConfig, updatedAt: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${updatedAt}:${config.brand.assetVersion}:${JSON.stringify(config)}`)
    .digest('hex')
    .slice(0, 16);
  return `W/"hs-${hash}"`;
}

export async function getActiveHomepageConfig(db: Kysely<DatabaseSchema>): Promise<{
  config: HomepageConfig;
  updatedAt: string;
  updatedBy: string | null;
}> {
  const row = await db
    .selectFrom('site_branding_config')
    .selectAll()
    .where('id', '=', ACTIVE_HOMEPAGE_CONFIG_ID)
    .executeTakeFirst();

  if (row) {
    try {
      const parsed = JSON.parse(row.config_json) as unknown;
      return {
        config: normalizeHomepageConfig(parsed),
        updatedAt: row.updated_at,
        updatedBy: row.updated_by,
      };
    } catch {
      return {
        config: cloneDefaultHomepageConfig(),
        updatedAt: row.updated_at,
        updatedBy: row.updated_by,
      };
    }
  }

  // Respect initial branding siteName if already customized in legacy General Settings
  const branding = await getSetting<BrandingSettings>(db, 'branding', DEFAULT_BRANDING);
  const base = cloneDefaultHomepageConfig();
  if (branding.siteName && branding.siteName !== DEFAULT_BRANDING.siteName) {
    base.brand.appName = branding.siteName;
  }

  return {
    config: base,
    updatedAt: '1970-01-01T00:00:00.000Z',
    updatedBy: null,
  };
}

export async function saveActiveHomepageConfig(
  db: Kysely<DatabaseSchema>,
  config: HomepageConfig,
  updatedBy: string | null
): Promise<{ config: HomepageConfig; updatedAt: string }> {
  const now = new Date().toISOString();
  const validated = homepageConfigSchema.parse(config);
  validated.brand.assetVersion = (validated.brand.assetVersion || 1) + 1;

  await db
    .insertInto('site_branding_config')
    .values({
      id: ACTIVE_HOMEPAGE_CONFIG_ID,
      config_json: JSON.stringify(validated),
      updated_at: now,
      updated_by: updatedBy,
    })
    .onConflict((oc) =>
      oc.column('id').doUpdateSet({
        config_json: JSON.stringify(validated),
        updated_at: now,
        updated_by: updatedBy,
      })
    )
    .execute();

  return { config: validated, updatedAt: now };
}
