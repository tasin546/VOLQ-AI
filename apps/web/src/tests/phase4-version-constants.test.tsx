import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AboutSection } from '../components/settings/sections/AboutSection';

describe('Phase 4 web version & attachment constants', () => {
  it('AboutSection displays package.json version instead of hardcoded v0.1.0', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(import.meta.dirname, '../../package.json'), 'utf8')
    ) as { version: string };

    const html = ReactDOMServer.renderToStaticMarkup(
      <AboutSection onNavigateSection={() => {}} />
    );
    expect(html).toContain(`v${pkg.version}`);
    expect(html).not.toContain('v0.1.0');
  });

  it('Composer and image upload components import shared MAX_IMAGE_BYTES / MAX_IMAGES_PER_MESSAGE constants', async () => {
    const modPath = path.resolve(import.meta.dirname, '../lib/constants.ts');
    expect(fs.existsSync(modPath)).toBe(true);
    const constants = (await import(modPath)) as {
      MAX_IMAGES_PER_MESSAGE: number;
      MAX_IMAGE_BYTES: number;
      MAX_AVATAR_BYTES: number;
    };
    expect(constants.MAX_IMAGES_PER_MESSAGE).toBe(4);
    expect(constants.MAX_IMAGE_BYTES).toBe(5 * 1024 * 1024);
    expect(constants.MAX_AVATAR_BYTES).toBe(5 * 1024 * 1024);

    const composerSrc = fs.readFileSync(
      path.resolve(import.meta.dirname, '../components/chat/Composer.tsx'),
      'utf8'
    );
    expect(composerSrc).toContain('MAX_IMAGES_PER_MESSAGE');
    expect(composerSrc).toContain('MAX_IMAGE_BYTES');
  });
});
