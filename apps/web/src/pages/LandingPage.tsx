import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Github, Sparkles, Terminal } from 'lucide-react';
import { WALLPAPER_MANIFEST } from '../assets/wallpaperManifest';
import {
  HomepageActionLink,
  PublicSiteFooter,
  PublicSiteHeader,
} from '../components/public/PublicSiteChrome';
import {
  FEATURE_ICON_MAP,
  type HomepageConfig,
  sanitizeHomepageUrl,
} from '../lib/homepageConfig';
import { useUiStore } from '../stores/uiStore';

export interface LandingPageProps {
  configOverride?: HomepageConfig;
  previewMode?: boolean;
  previewMobile?: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  configOverride,
  previewMode = false,
  previewMobile = false,
}) => {
  const storeConfig = useUiStore((s) => s.homepageConfig);
  const config = configOverride ?? storeConfig;

  const { hero, sections } = config;
  const visibleButtons = hero.ctaButtons.filter((b) => !b.hidden);
  const visibleStarterPrompts = hero.starterPrompts.filter((p) => !p.hidden);
  const visibleCards = sections.featureCards.filter((c) => !c.hidden);

  const badgeSafeHref = hero.badge.href ? sanitizeHomepageUrl(hero.badge.href) : null;
  const customHeroBgUrl =
    (hero.backgroundMode === 'upload' || hero.backgroundMode === 'url') &&
    hero.backgroundImageUrl
      ? sanitizeHomepageUrl(hero.backgroundImageUrl)
      : null;

  const teaserHref = sanitizeHomepageUrl(sections.setupTeaserCtaHref) ?? '/docs';

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicSiteHeader configOverride={config} previewMode={previewMode} />

      <main id={previewMode ? undefined : 'main-content'} className="flex-1">
        {hero.visible && (
          <section className="relative overflow-hidden bg-[var(--bg)]">
            {hero.backgroundMode === 'default' && (
              <div aria-hidden="true" className="absolute inset-0 pointer-events-none select-none">
                <picture>
                  <source
                    type="image/avif"
                    srcSet={WALLPAPER_MANIFEST.srcset.avif}
                    sizes={WALLPAPER_MANIFEST.sizes}
                  />
                  <source
                    type="image/webp"
                    srcSet={WALLPAPER_MANIFEST.srcset.webp}
                    sizes={WALLPAPER_MANIFEST.sizes}
                  />
                  <img
                    src={WALLPAPER_MANIFEST.defaultSrc}
                    srcSet={WALLPAPER_MANIFEST.srcset.jpg}
                    sizes={WALLPAPER_MANIFEST.sizes}
                    alt=""
                    role="presentation"
                    decoding="async"
                    className="h-full w-full object-cover opacity-50 scale-[1.02]"
                    style={{ objectPosition: '54% 44%' }}
                  />
                </picture>
                <div className="absolute inset-0 bg-[var(--bg)]/55" />
                <div
                  className="absolute inset-0"
                  style={{ background: 'var(--wallpaper-scrim-left)' }}
                />
                <div
                  className="absolute inset-0"
                  style={{ background: 'var(--wallpaper-scrim-vignette)' }}
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background: 'linear-gradient(180deg, transparent 50%, var(--bg) 100%)',
                  }}
                />
              </div>
            )}

            {(hero.backgroundMode === 'upload' || hero.backgroundMode === 'url') &&
              customHeroBgUrl && (
                <div aria-hidden="true" className="absolute inset-0 pointer-events-none select-none">
                  <img
                    src={customHeroBgUrl}
                    alt=""
                    role="presentation"
                    decoding="async"
                    className="h-full w-full object-cover opacity-50 scale-[1.02]"
                  />
                  <div className="absolute inset-0 bg-[var(--bg)]/60" />
                  <div
                    className="absolute inset-0"
                    style={{ background: 'var(--wallpaper-scrim-left)' }}
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(180deg, transparent 50%, var(--bg) 100%)',
                    }}
                  />
                </div>
              )}

            {hero.backgroundMode === 'surface' && (
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none select-none"
                style={{
                  background:
                    'radial-gradient(ellipse at 20% 20%, var(--surface-raised) 0%, var(--bg) 72%)',
                }}
              />
            )}

            <div
              className={`relative z-10 max-w-6xl mx-auto px-4 sm:px-6 ${
                previewMobile ? 'pt-10 pb-12' : 'pt-14 pb-16 sm:pt-24 sm:pb-24'
              }`}
            >
              <div className="max-w-3xl space-y-6">
                {hero.badge.visible && hero.badge.text && (
                  badgeSafeHref ? (
                    badgeSafeHref.startsWith('/') ? (
                      <Link
                        to={badgeSafeHref}
                        onClick={previewMode ? (e) => e.preventDefault() : undefined}
                        className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg)]/70 backdrop-blur-md text-xs text-[var(--text-2)] hover:text-[var(--text)] transition-colors"
                      >
                        {hero.badge.text}
                      </Link>
                    ) : (
                      <a
                        href={badgeSafeHref}
                        target={hero.badge.openInNewTab ? '_blank' : undefined}
                        rel={hero.badge.openInNewTab ? 'noopener noreferrer' : undefined}
                        onClick={previewMode ? (e) => e.preventDefault() : undefined}
                        className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg)]/70 backdrop-blur-md text-xs text-[var(--text-2)] hover:text-[var(--text)] transition-colors"
                      >
                        {hero.badge.text}
                      </a>
                    )
                  ) : (
                    <p className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg)]/70 backdrop-blur-md text-xs text-[var(--text-2)]">
                      {hero.badge.text}
                    </p>
                  )
                )}

                <h1
                  className={`font-semibold tracking-[-0.03em] leading-[1.08] text-[var(--wallpaper-content-text)] ${
                    previewMobile ? 'text-3xl' : 'text-4xl sm:text-5xl md:text-6xl'
                  }`}
                >
                  {hero.headline}
                </h1>

                {hero.description && (
                  <p className="text-base sm:text-lg leading-relaxed text-[var(--wallpaper-content-muted)] max-w-2xl">
                    {hero.description}
                  </p>
                )}

                {visibleButtons.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {visibleButtons.map((btn) => {
                      const iconRight =
                        btn.variant === 'primary' ? (
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        ) : btn.target === '/docs' ? (
                          <Terminal className="w-4 h-4" aria-hidden="true" />
                        ) : btn.target.includes('github.com') ? (
                          <Github className="w-4 h-4" aria-hidden="true" />
                        ) : undefined;

                      return (
                        <HomepageActionLink
                          key={btn.id}
                          item={btn}
                          zone="hero"
                          previewMode={previewMode}
                          iconRight={iconRight}
                        />
                      );
                    })}
                  </div>
                )}

                {hero.starterPromptsVisible && visibleStarterPrompts.length > 0 && (
                  <div
                    aria-label="Quick-start prompts"
                    className="flex flex-wrap items-center gap-2 pt-2"
                  >
                    {visibleStarterPrompts.map((chip) => (
                      <Link
                        key={chip.id}
                        to={`/chat?prompt=${encodeURIComponent(chip.prompt)}`}
                        onClick={previewMode ? (e) => e.preventDefault() : undefined}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)]/65 backdrop-blur-md text-xs text-[var(--wallpaper-content-text)] hover:bg-[var(--surface-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      >
                        <Sparkles className="w-3 h-3 text-[var(--text-muted)]" aria-hidden="true" />
                        <span>{chip.label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {sections.featuresVisible && (
          <section
            aria-labelledby={previewMode ? undefined : 'features-heading'}
            className="border-t border-[var(--border)] bg-[var(--bg)] py-14 sm:py-16"
          >
            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="max-w-2xl space-y-2">
                <h2
                  id={previewMode ? undefined : 'features-heading'}
                  className="text-xl sm:text-2xl font-semibold text-[var(--text)]"
                >
                  {sections.featuresHeading}
                </h2>
                {sections.featuresSubheading && (
                  <p className="text-sm text-[var(--text-muted)]">{sections.featuresSubheading}</p>
                )}
              </div>

              {visibleCards.length > 0 && (
                <div
                  className={`grid gap-4 ${
                    previewMobile
                      ? 'grid-cols-1'
                      : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {visibleCards.map((cap) => {
                    const Icon = FEATURE_ICON_MAP[cap.icon] ?? Sparkles;
                    return (
                      <article
                        key={cap.id}
                        className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5"
                      >
                        <div className="w-9 h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] flex items-center justify-center text-[var(--text)]">
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--text)]">{cap.title}</h3>
                        <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-muted)]">
                          {cap.description}
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {sections.setupTeaserVisible && (
          <section className="border-t border-[var(--border)] bg-[var(--bg)] py-10 sm:py-12">
            <div className="max-w-6xl mx-auto px-4 sm:px-6">
              <div className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <h2 className="text-lg font-semibold text-[var(--text)]">
                    {sections.setupTeaserTitle}
                  </h2>
                  {sections.setupTeaserBody && (
                    <p className="text-sm text-[var(--text-muted)]">{sections.setupTeaserBody}</p>
                  )}
                </div>
                {sections.setupTeaserCtaLabel && (
                  teaserHref.startsWith('/') ? (
                    <Link
                      to={teaserHref}
                      onClick={previewMode ? (e) => e.preventDefault() : undefined}
                      className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs sm:text-sm font-semibold shrink-0 hover:opacity-90 transition-opacity"
                    >
                      {sections.setupTeaserCtaLabel}
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <a
                      href={teaserHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={previewMode ? (e) => e.preventDefault() : undefined}
                      className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs sm:text-sm font-semibold shrink-0 hover:opacity-90 transition-opacity"
                    >
                      {sections.setupTeaserCtaLabel}
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </a>
                  )
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <PublicSiteFooter configOverride={config} previewMode={previewMode} />
    </div>
  );
};

export default LandingPage;
