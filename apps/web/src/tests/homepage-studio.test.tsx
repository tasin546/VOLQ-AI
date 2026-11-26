import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  cloneDefaultHomepageConfig,
  resolveActionTarget,
  sanitizeHomepageUrl,
} from '../lib/homepageConfig';
import { LandingPage } from '../pages/LandingPage';
import {
  normalizeSettingsSection,
  SETTINGS_NAV_ITEMS,
} from '../components/settings/SettingsSearchIndex';
import { useUiStore } from '../stores/uiStore';

describe('Homepage & White-Label Studio frontend rendering & safety', () => {
  beforeEach(() => {
    useUiStore.setState({ homepageConfig: cloneDefaultHomepageConfig() });
  });

  it('sanitizes dangerous URLs on the client and resolves prompt/route targets safely', () => {
    expect(sanitizeHomepageUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeHomepageUrl('data:text/html,<svg onload=alert(1)>')).toBeNull();
    expect(sanitizeHomepageUrl('//evil.example/redirect')).toBeNull();
    expect(sanitizeHomepageUrl('/docs')).toBe('/docs');
    expect(sanitizeHomepageUrl('https://github.com/tasin546/VOLQ-AI')).toBe(
      'https://github.com/tasin546/VOLQ-AI'
    );

    expect(
      resolveActionTarget({
        actionType: 'prompt',
        target: 'Summarize release notes',
      })
    ).toEqual({
      kind: 'internal',
      href: '/chat?prompt=Summarize%20release%20notes',
    });

    expect(
      resolveActionTarget({
        actionType: 'url',
        target: 'javascript:alert(1)',
      })
    ).toEqual({
      kind: 'invalid',
      href: '#',
    });
  });

  it('renders customized white-label copy, escapes HTML entities, hides disabled buttons/sections, and supports starter chips', () => {
    const custom = cloneDefaultHomepageConfig();
    custom.brand.appName = 'Acme Workspace';
    custom.brand.logoMode = 'text-only';
    custom.hero.headline = 'Trusted <script>alert(1)</script> Inference';
    custom.hero.ctaButtons = custom.hero.ctaButtons.map((btn) => ({ ...btn, hidden: true }));
    custom.header.links = custom.header.links.map((link) => ({ ...link, hidden: true }));
    custom.hero.starterPromptsVisible = true;
    custom.hero.starterPrompts = [
      { id: 'c1', label: 'Daily Standup', prompt: 'Draft a concise standup update.', hidden: false },
    ];
    custom.sections.featuresVisible = false;
    custom.footer.copyrightText = 'Copyright Acme Corp';
    custom.footer.showPoweredBy = true;

    const html = ReactDOMServer.renderToString(
      <MemoryRouter>
        <LandingPage configOverride={custom} />
      </MemoryRouter>
    );

    expect(html).toContain('Acme Workspace');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('Open Workspace');
    expect(html).not.toContain('Read Setup Docs');
    expect(html).not.toContain('Built for private inference on infrastructure you own');
    expect(html).toContain('Daily Standup');
    expect(html).toContain('/chat?prompt=Draft%20a%20concise%20standup%20update.');
    expect(html).toContain('Copyright Acme Corp');
    expect(html).toContain('Powered by VOLQ AI');
  });

  it('gates admin-homepage settings section to administrators only', () => {
    const navItem = SETTINGS_NAV_ITEMS.find((item) => item.id === 'admin-homepage');
    expect(navItem).toBeDefined();
    expect(navItem?.adminOnly).toBe(true);
    expect(navItem?.label).toBe('Homepage & Branding');

    expect(normalizeSettingsSection('admin-homepage', false)).toBe('account');
    expect(normalizeSettingsSection('homepage', false)).toBe('account');
    expect(normalizeSettingsSection('admin-homepage', true)).toBe('admin-homepage');
    expect(normalizeSettingsSection('homepage', true)).toBe('admin-homepage');
  });
});
