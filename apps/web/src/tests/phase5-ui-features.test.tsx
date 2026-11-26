import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SETTINGS_NAV_ITEMS } from '../components/settings/SettingsSearchIndex';

const SRC_ROOT = path.resolve(import.meta.dirname, '..');
const readSrc = (rel: string) => fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');

describe('Phase 5 web features (Compare, Personal Skills, Server Voice, Share Links)', () => {
  it('5a: App wires /compare route, SidebarNav links to Compare, and ComparePage exists', () => {
    expect(fs.existsSync(path.join(SRC_ROOT, 'pages/ComparePage.tsx'))).toBe(true);
    const appSrc = readSrc('App.tsx');
    expect(appSrc).toContain('/compare');
    const navSrc = readSrc('components/sidebar/SidebarNav.tsx');
    expect(navSrc).toContain('/compare');
  });

  it('5b: Skills settings section is accessible to non-admin users and Composer exposes skill selection', () => {
    const skillsNav = SETTINGS_NAV_ITEMS.find((item) => item.label === 'Skills');
    expect(skillsNav).toBeDefined();
    expect(skillsNav?.adminOnly).toBeFalsy();

    const composerSrc = readSrc('components/chat/Composer.tsx');
    expect(composerSrc).toContain('selectedSkillIds');
    const storeSrc = readSrc('stores/chatStore.ts');
    expect(storeSrc).toContain('skillIds');
  });

  it('5c: Admin VoiceSettingsSection is wired and Composer/MessageItem integrate server voice config', () => {
    expect(
      fs.existsSync(path.join(SRC_ROOT, 'components/settings/sections/admin/VoiceSettingsSection.tsx'))
    ).toBe(true);
    const voiceNav = SETTINGS_NAV_ITEMS.find((item) => item.id === 'admin-voice');
    expect(voiceNav?.adminOnly).toBe(true);

    const msgItemSrc = readSrc('components/chat/MessageItem.tsx');
    expect(msgItemSrc).toContain('/api/voice/synthesize');
  });

  it('5d: SharePage and TopBar share link controls exist', () => {
    expect(fs.existsSync(path.join(SRC_ROOT, 'pages/SharePage.tsx'))).toBe(true);
    const appSrc = readSrc('App.tsx');
    expect(appSrc).toContain('/share/:token');
    const topBarSrc = readSrc('components/chat/TopBar.tsx');
    expect(topBarSrc).toContain('/share');
  });
});
