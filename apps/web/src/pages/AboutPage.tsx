import React from 'react';
import { Link } from 'react-router-dom';
import { Github, Lock, Server, Shield } from 'lucide-react';
import { PublicSiteFooter, PublicSiteHeader } from '../components/public/PublicSiteChrome';
import { GITHUB_REPO_URL } from '../lib/seo';
import { useUiStore } from '../stores/uiStore';

export const AboutPage: React.FC = () => {
  const appName = useUiStore((s) => s.homepageConfig.brand.appName || 'VOLQ AI');
  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicSiteHeader />

      <main id="main-content" className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
        <header className="space-y-4">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text)]">
            About {appName}
          </h1>
          <p className="text-base leading-relaxed text-[var(--text-muted)]">
            {appName} is a free, MIT-licensed self-hosted AI workspace built with React 18, Vite, Fastify,
            SQLite, and PostgreSQL. It brings local Ollama engines and remote OpenAI-compatible APIs
            into one clean interface you control.
          </p>
        </header>

        <section aria-labelledby="mission-heading" className="space-y-3">
          <h2 id="mission-heading" className="text-lg font-semibold text-[var(--text)]">
            Open-source mission
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Most AI interfaces lock conversations and API keys inside hosted vendor dashboards or demand
            heavy orchestration just to talk to local weights. VOLQ AI ships as a compact TypeScript
            monorepo that starts with zero external database servers using embedded SQLite in WAL mode,
            while scaling cleanly to PostgreSQL and <code className="font-mono text-[var(--text)]">pgvector</code> when needed.
          </p>
        </section>

        <section aria-labelledby="privacy-heading" className="space-y-4">
          <h2 id="privacy-heading" className="text-lg font-semibold text-[var(--text)]">
            Privacy and security model
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
              <Shield className="w-4 h-4 text-[var(--text)]" aria-hidden="true" />
              <h3 className="text-sm font-medium text-[var(--text)]">Zero Telemetry</h3>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                No analytics SDKs, behavioral tracking, or remote telemetry beacons leave your server.
                Outbound calls go only to providers and OAuth issuers configured by administrators.
              </p>
            </div>

            <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
              <Lock className="w-4 h-4 text-[var(--text)]" aria-hidden="true" />
              <h3 className="text-sm font-medium text-[var(--text)]">Encrypted Credentials</h3>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Provider keys are encrypted at rest with AES-256-GCM, passwords are hashed with
                Argon2id, sessions use HttpOnly cookies with double-submit CSRF checks, and provider URLs pass SSRF validation.
              </p>
            </div>

            <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
              <Server className="w-4 h-4 text-[var(--text)]" aria-hidden="true" />
              <h3 className="text-sm font-medium text-[var(--text)]">Infrastructure Ownership</h3>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Keep chats, uploaded Knowledge Base documents, vector embeddings, and user accounts inside your own Docker host, VPS, or cloud runtime.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[var(--text)]">Inspect the source code</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Review migrations, provider integrations, and security policies directly on GitHub.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/docs"
              className="px-4 py-2 rounded-full border border-[var(--border-strong)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              Read Setup Docs
            </Link>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Github className="w-3.5 h-3.5" aria-hidden="true" />
              github.com/tasin546/VOLQ-AI
            </a>
          </div>
        </section>
      </main>

      <PublicSiteFooter />
    </div>
  );
};

export default AboutPage;
