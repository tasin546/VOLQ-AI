import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Github } from 'lucide-react';
import {
  type HomepageButtonVariant,
  type HomepageConfig,
  type HomepageNavItem,
  resolveActionTarget,
  sanitizeHomepageUrl,
} from '../../lib/homepageConfig';
import { normalizePublicPath } from '../../lib/seo';
import { useUiStore } from '../../stores/uiStore';
import { BrandMark } from '../brand/BrandMark';

export function getNavItemVariantClass(
  variant: HomepageButtonVariant,
  isActive: boolean,
  zone: 'header' | 'hero'
): string {
  if (zone === 'header') {
    if (variant === 'primary') {
      return 'px-3 py-1.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 transition-opacity';
    }
    if (variant === 'secondary') {
      return 'px-3 py-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-xs sm:text-sm font-medium whitespace-nowrap text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors';
    }
    return `px-2.5 sm:px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
      isActive
        ? 'bg-[var(--surface-active)] text-[var(--text)]'
        : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]'
    }`;
  }

  if (variant === 'primary') {
    return 'inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-[var(--wallpaper-cta-bg)] text-[var(--wallpaper-cta-text)] text-sm font-semibold hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]';
  }
  if (variant === 'secondary') {
    return 'inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full border border-[var(--border-strong)] bg-[var(--bg)]/70 backdrop-blur-md text-sm font-medium text-[var(--wallpaper-content-text)] hover:bg-[var(--surface-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]';
  }
  return 'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-full text-sm font-medium text-[var(--wallpaper-content-muted)] hover:text-[var(--wallpaper-content-text)] hover:bg-[var(--surface-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]';
}

export const HomepageActionLink: React.FC<{
  item: HomepageNavItem;
  zone: 'header' | 'hero';
  active?: boolean;
  previewMode?: boolean;
  iconRight?: React.ReactNode;
}> = ({ item, zone, active = false, previewMode = false, iconRight }) => {
  const resolved = resolveActionTarget(item);
  if (resolved.kind === 'invalid') return null;

  const className = `${getNavItemVariantClass(item.variant, active, zone)} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]`;

  const handlePreviewClick = previewMode
    ? (e: React.MouseEvent) => {
        e.preventDefault();
      }
    : undefined;

  if (resolved.kind === 'external' || item.openInNewTab) {
    return (
      <a
        href={resolved.href}
        target={item.openInNewTab ? '_blank' : undefined}
        rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
        onClick={handlePreviewClick}
        className={className}
      >
        <span>{item.label}</span>
        {iconRight}
      </a>
    );
  }

  return (
    <Link
      to={resolved.href}
      aria-current={active ? 'page' : undefined}
      onClick={handlePreviewClick}
      className={className}
    >
      <span>{item.label}</span>
      {iconRight}
    </Link>
  );
};

export const PublicSiteHeader: React.FC<{
  rightSlot?: React.ReactNode;
  configOverride?: HomepageConfig;
  previewMode?: boolean;
}> = ({ rightSlot, configOverride, previewMode = false }) => {
  const location = useLocation();
  const storeConfig = useUiStore((s) => s.homepageConfig);
  const config = configOverride ?? storeConfig;

  if (!config.header.visible) {
    return null;
  }

  const current = normalizePublicPath(location.pathname);
  const visibleLinks = config.header.links.filter((link) => !link.hidden);

  return (
    <header className="w-full border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-md sticky top-0 z-30">
      {!previewMode && (
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 z-50 px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold shadow-lg focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
        >
          Skip to main content
        </a>
      )}

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 sm:py-0 sm:h-16 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
        <Link
          to="/"
          aria-label={`${config.brand.appName || 'VOLQ AI'} home`}
          onClick={previewMode ? (e) => e.preventDefault() : undefined}
          className="inline-flex items-center gap-2.5 shrink-0 self-start sm:self-auto rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <BrandMark
            size={28}
            showName
            useHomepageBrand
            homepageOverride={config}
            className="text-[var(--text)]"
          />
        </Link>

        {(visibleLinks.length > 0 || rightSlot) && (
          <nav
            aria-label="Primary navigation"
            className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-1 sm:gap-2 flex-wrap sm:flex-nowrap"
          >
            {visibleLinks.map((item) => {
              const active =
                item.actionType === 'route' &&
                normalizePublicPath(item.target) === current;
              return (
                <HomepageActionLink
                  key={item.id}
                  item={item}
                  zone="header"
                  active={active}
                  previewMode={previewMode}
                />
              );
            })}
            {rightSlot}
          </nav>
        )}
      </div>
    </header>
  );
};

export const PublicSiteFooter: React.FC<{
  configOverride?: HomepageConfig;
  previewMode?: boolean;
}> = ({ configOverride, previewMode = false }) => {
  const storeConfig = useUiStore((s) => s.homepageConfig);
  const config = configOverride ?? storeConfig;

  if (!config.footer.visible) {
    return null;
  }

  const appName = config.brand.appName || 'VOLQ AI';
  const visibleLinks = config.footer.links.filter((l) => !l.hidden);

  return (
    <footer className="w-full border-t border-[var(--border)] bg-[var(--bg)] py-8 px-4 sm:px-6 mt-auto">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
        <div className="space-y-1">
          <div className="font-medium text-[var(--text)]">{appName}</div>
          {config.footer.copyrightText && <p>{config.footer.copyrightText}</p>}
          {config.footer.showPoweredBy && appName !== 'VOLQ AI' && (
            <p className="text-[11px] text-[var(--text-subtle)]">Powered by VOLQ AI</p>
          )}
        </div>

        {visibleLinks.length > 0 && (
          <div className="flex items-center flex-wrap gap-x-5 gap-y-2">
            {visibleLinks.map((item) => {
              const safeHref = sanitizeHomepageUrl(item.href);
              if (!safeHref) return null;
              const isExternal = safeHref.startsWith('http://') || safeHref.startsWith('https://');
              const isGithub = safeHref.includes('github.com');

              if (isExternal || item.openInNewTab) {
                return (
                  <a
                    key={item.id}
                    href={safeHref}
                    target={item.openInNewTab ? '_blank' : undefined}
                    rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
                    onClick={previewMode ? (e) => e.preventDefault() : undefined}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded"
                  >
                    {isGithub && <Github className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </a>
                );
              }

              return (
                <Link
                  key={item.id}
                  to={safeHref}
                  onClick={previewMode ? (e) => e.preventDefault() : undefined}
                  className="hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded"
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </footer>
  );
};
