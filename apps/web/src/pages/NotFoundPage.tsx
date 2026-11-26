import React from 'react';
import { Link } from 'react-router-dom';
import { PublicSiteFooter, PublicSiteHeader } from '../components/public/PublicSiteChrome';
import { useUiStore } from '../stores/uiStore';

export const NotFoundPage: React.FC = () => {
  const appName = useUiStore((s) => s.homepageConfig.brand.appName || 'VOLQ AI');
  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicSiteHeader />

      <main id="main-content" className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-20 flex flex-col items-start justify-center space-y-4">
        <p className="text-xs font-mono text-[var(--text-muted)]">404</p>
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)]">
          Page not found
        </h1>
        <p className="text-sm text-[var(--text-muted)] leading-relaxed">
          The page you requested does not exist on this {appName} instance.
        </p>
        <div className="flex items-center gap-3 pt-2">
          <Link
            to="/"
            className="inline-flex items-center px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Back to Home
          </Link>
          <Link
            to="/docs"
            className="inline-flex items-center px-4 py-2 rounded-full border border-[var(--border-strong)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Setup Docs
          </Link>
        </div>
      </main>

      <PublicSiteFooter />
    </div>
  );
};

export default NotFoundPage;
