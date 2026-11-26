import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = path.resolve(import.meta.dirname, '..');

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'tests' || entry.name === 'assets') continue;
      out.push(...walkFiles(full));
    } else if (/\.(css|ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function extractDeclaredTokens(cssBlock: string): Set<string> {
  const tokens = new Set<string>();
  const re = /(--[a-z0-9-]+)\s*:/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(cssBlock)) !== null) {
    tokens.add(match[1]!);
  }
  return tokens;
}

describe('Item 15: CSS custom property token coverage across all themes', () => {
  it('declares every var(--*) referenced anywhere in apps/web/src across Obsidian, AMOLED, and Frost', () => {
    const tokensCss = fs.readFileSync(path.join(SRC_ROOT, 'styles/tokens.css'), 'utf8');
    const allDeclared = extractDeclaredTokens(tokensCss);

    const obsidianBlock = tokensCss.split("[data-theme='amoled']")[0] ?? '';
    const amoledBlock =
      (tokensCss.split("[data-theme='amoled']")[1] ?? '').split("[data-theme='light']")[0] ?? '';
    const frostBlock =
      (tokensCss.split("[data-theme='frost']")[1] ?? '').split('@media (prefers-contrast: more)')[0] ??
      '';

    const requiredSemantic = [
      '--surface-1',
      '--surface-2',
      '--surface-3',
      '--text-2',
      '--text-3',
      '--accent-fg',
      '--accent-subtle',
      '--radius-xs',
      '--shadow-lg',
    ];

    for (const token of requiredSemantic) {
      expect(extractDeclaredTokens(obsidianBlock), `Obsidian missing ${token}`).toContain(token);
      expect(extractDeclaredTokens(amoledBlock), `AMOLED missing ${token}`).toContain(token);
      expect(extractDeclaredTokens(frostBlock), `Frost missing ${token}`).toContain(token);
    }

    const undefinedRefs: Array<{ file: string; token: string }> = [];
    const varRefRe = /var\(\s*(--[a-z0-9-]+)/gi;

    for (const file of walkFiles(SRC_ROOT)) {
      const content = fs.readFileSync(file, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = varRefRe.exec(content)) !== null) {
        const token = match[1]!;
        if (!allDeclared.has(token)) {
          undefinedRefs.push({
            file: path.relative(SRC_ROOT, file),
            token,
          });
        }
      }
    }

    expect(undefinedRefs).toEqual([]);
  });
});
