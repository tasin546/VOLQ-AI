import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CheckInboxPage } from '../pages/CheckInboxPage';
import { VerifyEmailPage } from '../pages/VerifyEmailPage';

const SRC_ROOT = path.resolve(import.meta.dirname, '..');
const readSrc = (rel: string) => fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');

describe('Phase 3 UI, UX, accessibility & performance regressions', () => {
  it('Item 16 & 17: PopoverContent uses opaque surface and WelcomePage preview badge uses contrast-safe tokens', () => {
    const primitives = readSrc('components/ui/Primitives.tsx');
    const popoverSection = primitives.slice(primitives.indexOf('export const PopoverContent'));
    expect(popoverSection).toContain('bg-[var(--glass-solid)]');
    expect(popoverSection).toContain('collisionPadding');

    const composer = readSrc('components/chat/Composer.tsx');
    expect(composer).not.toMatch(/<AppTooltip[^>]*>\s*<AppPopover\.Trigger/);
    expect(composer).toContain('onEscapeKeyDown');

    const welcomePage = readSrc('pages/WelcomePage.tsx');
    expect(welcomePage).not.toContain('text-amber-200');
    expect(welcomePage).toContain('bg-[var(--glass-solid)]');
  });

  it('Item 18: UsageLimitsSection provides mobile stacked cards below md breakpoint', () => {
    const src = readSrc('components/settings/sections/admin/UsageLimitsSection.tsx');
    expect(src).toContain('md:hidden');
    expect(src).toContain('hidden md:block');
  });

  it('Item 19: Auth links point to /login, avatar GET uses /api/users/:id/avatar, reactive modal, safe export, preview & tooltip hygiene', () => {
    const checkHtml = ReactDOMServer.renderToStaticMarkup(
      <MemoryRouter>
        <CheckInboxPage />
      </MemoryRouter>
    );
    expect(checkHtml).toContain('href="/login"');
    expect(checkHtml).not.toContain('href="/auth"');

    const verifySrc = readSrc('pages/VerifyEmailPage.tsx');
    expect(verifySrc).toContain('to="/login"');
    expect(verifySrc).not.toContain('to="/auth"');
    expect(VerifyEmailPage).toBeDefined();

    const onboardingSrc = readSrc('components/onboarding/FirstRunSetupModal.tsx');
    expect(onboardingSrc).not.toContain('/api/me/avatar');
    expect(onboardingSrc).toContain('/api/users/${user.id}/avatar');

    const settingsSrc = readSrc('components/settings/SettingsModal.tsx');
    expect(settingsSrc).toMatch(/matchMedia|addEventListener\(['"]resize/);

    const connSrc = readSrc('components/settings/sections/admin/ConnectionsSettingsSection.tsx');
    const refreshIdx = connSrc.indexOf('await refreshModels()');
    const afterRefresh = connSrc.slice(refreshIdx);
    expect(afterRefresh).toContain('await loadData()');

    const topBarSrc = readSrc('components/chat/TopBar.tsx');
    expect(topBarSrc).not.toContain('window.open(');

    const appShellSrc = readSrc('components/layout/AppShell.tsx');
    expect(appShellSrc).toContain("location.pathname === '/welcome'");

    const sidebarHeaderSrc = readSrc('components/sidebar/SidebarHeader.tsx');
    expect(sidebarHeaderSrc).toContain('disableTooltip={mobile}');
  });

  it('Item 20: KnowledgeSettingsSection uses semantic buttons and SkillsSettingsSection labels icon buttons', () => {
    const kbSrc = readSrc('components/settings/sections/admin/KnowledgeSettingsSection.tsx');
    expect(kbSrc).not.toMatch(/<div\s+key=\{b\.id\}\s+onClick=/);

    const skillsSrc = readSrc('components/settings/sections/SkillsSettingsSection.tsx');
    expect(skillsSrc).toContain('aria-label={`Edit ${skill.name}`}');
    expect(skillsSrc).toContain('aria-label={`Delete ${skill.name}`}');
  });

  it('Item 21: Removes AI-slop tells (animate-pulse, tracked uppercase eyebrow, transition-all)', () => {
    for (const rel of [
      'components/chat/Composer.tsx',
      'App.tsx',
      'components/ui/Primitives.tsx',
    ]) {
      expect(readSrc(rel), rel).not.toContain('animate-pulse');
    }

    for (const rel of [
      'pages/AuthPage.tsx',
      'components/welcome/WelcomeHero.tsx',
      'components/welcome/WelcomeTopBar.tsx',
      'components/onboarding/FirstRunSetupModal.tsx',
      'components/chat/CameraCaptureModal.tsx',
      'components/chat/Composer.tsx',
    ]) {
      expect(readSrc(rel), rel).not.toContain('transition-all');
    }

    const hero = readSrc('components/welcome/WelcomeHero.tsx');
    expect(hero).not.toContain('tracking-[0.18em] uppercase');
    const models = readSrc('components/settings/sections/admin/ModelsSettingsSection.tsx');
    expect(models).not.toContain('font-mono uppercase');
  });

  it('Item 22: Vite splits vendor chunks and MessageList virtualizes long conversations', () => {
    const viteCfg = fs.readFileSync(path.join(SRC_ROOT, '../vite.config.ts'), 'utf8');
    expect(viteCfg).toContain('manualChunks');

    const msgList = readSrc('components/chat/MessageList.tsx');
    expect(msgList).toContain('useVirtualizer');

    const composerSrc = readSrc('components/chat/Composer.tsx');
    expect(composerSrc).toContain('el.offsetParent === null');
    expect(composerSrc).toContain('onExternalDraftConsumedRef');
    const chatPageSrc = readSrc('pages/ChatPage.tsx');
    expect(chatPageSrc).toContain('useCallback(() => setDraft');
  });
});
