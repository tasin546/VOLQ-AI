import { describe, expect, it } from 'vitest';
import {
  cloneDefaultHomepageConfig,
  DEFAULT_HOMEPAGE_CONFIG,
  homepageConfigSchema,
  sanitizeHomepageUrl,
} from '../lib/homepageConfig.js';

describe('homepageConfig validation and URL sanitization', () => {
  it('accepts safe relative routes and https/http URLs while rejecting dangerous protocols', () => {
    expect(sanitizeHomepageUrl('/')).toBe('/');
    expect(sanitizeHomepageUrl('/login?mode=register')).toBe('/login?mode=register');
    expect(sanitizeHomepageUrl('https://volqai.app/docs')).toBe('https://volqai.app/docs');
    expect(sanitizeHomepageUrl('http://localhost:3000/about')).toBe('http://localhost:3000/about');

    expect(sanitizeHomepageUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeHomepageUrl('JAVASCRIPT:alert(1)')).toBeNull();
    expect(sanitizeHomepageUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeHomepageUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeHomepageUrl('//evil.example.com/phish')).toBeNull();
    expect(sanitizeHomepageUrl('/\\evil.example.com')).toBeNull();
    expect(sanitizeHomepageUrl('/docs\n<script>')).toBeNull();
    expect(sanitizeHomepageUrl('')).toBeNull();
  });

  it('validates DEFAULT_HOMEPAGE_CONFIG cleanly', () => {
    const parsed = homepageConfigSchema.parse(cloneDefaultHomepageConfig());
    expect(parsed.brand.appName).toBe(DEFAULT_HOMEPAGE_CONFIG.brand.appName);
    expect(parsed.header.links).toHaveLength(4);
    expect(parsed.hero.ctaButtons).toHaveLength(3);
    expect(parsed.sections.featureCards).toHaveLength(6);
  });

  it('rejects XSS URLs, unknown route shapes, and over-limit CTA arrays', () => {
    const badHref = cloneDefaultHomepageConfig();
    badHref.hero.ctaButtons[0]!.target = 'javascript:alert(1)';
    badHref.hero.ctaButtons[0]!.actionType = 'url';
    expect(() => homepageConfigSchema.parse(badHref)).toThrow();

    const tooManyButtons = cloneDefaultHomepageConfig();
    tooManyButtons.hero.ctaButtons = Array.from({ length: 7 }, (_, i) => ({
      id: `btn-${i}`,
      label: `Button ${i}`,
      actionType: 'route' as const,
      target: '/docs',
      variant: 'secondary' as const,
      hidden: false,
      openInNewTab: false,
    }));
    expect(() => homepageConfigSchema.parse(tooManyButtons)).toThrow(/at most 6/);
  });

  it('normalizes unknown card icon names safely to Sparkles', () => {
    const cfg = cloneDefaultHomepageConfig();
    cfg.sections.featureCards[0]!.icon = 'ArbitraryEvilComponent';
    const parsed = homepageConfigSchema.parse(cfg);
    expect(parsed.sections.featureCards[0]!.icon).toBe('Sparkles');
  });
});
