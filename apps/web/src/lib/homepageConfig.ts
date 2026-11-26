import {
  Aperture,
  BookOpen,
  Bot,
  Brain,
  Code2,
  Compass,
  Cpu,
  Database,
  Flame,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Lock,
  type LucideIcon,
  MessageSquare,
  Rocket,
  Server,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  Workflow,
  Zap,
} from 'lucide-react';
import { GITHUB_REPO_URL } from './seo';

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

export const FEATURE_ICON_MAP: Record<string, LucideIcon> = {
  Cpu,
  Database,
  BookOpen,
  ShieldCheck,
  KeyRound,
  Layers,
  Sparkles,
  Terminal,
  Globe,
  Zap,
  Code2,
  HardDrive,
  Lock,
  Server,
  Workflow,
  MessageSquare,
  Rocket,
  Sliders,
  Compass,
  Brain,
  Flame,
  Bot,
  Aperture,
};

export const FEATURE_ICON_NAMES = Object.keys(FEATURE_ICON_MAP);

export const BUILTIN_ROUTE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '/', label: 'Home (/)' },
  { value: '/login', label: 'Sign In (/login)' },
  { value: '/login?mode=register', label: 'Create Account (/login?mode=register)' },
  { value: '/register', label: 'Register (/register)' },
  { value: '/chat', label: 'Open Chat (/chat)' },
  { value: '/docs', label: 'Docs (/docs)' },
  { value: '/about', label: 'About (/about)' },
];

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

export function cloneDefaultHomepageConfig(): HomepageConfig {
  return structuredClone(DEFAULT_HOMEPAGE_CONFIG);
}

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
  if (hasControlOrBackslashChar(trimmed)) return null;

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

export function resolveActionTarget(
  item: Pick<HomepageNavItem, 'actionType' | 'target'>
): { kind: 'internal' | 'external' | 'invalid'; href: string } {
  if (item.actionType === 'prompt') {
    const encoded = encodeURIComponent(item.target.trim());
    return { kind: 'internal', href: `/chat?prompt=${encoded}` };
  }
  const safe = sanitizeHomepageUrl(item.target);
  if (!safe) {
    return { kind: 'invalid', href: '#' };
  }
  if (safe.startsWith('/')) {
    return { kind: 'internal', href: safe };
  }
  return { kind: 'external', href: safe };
}
