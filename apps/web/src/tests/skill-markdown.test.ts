import { describe, expect, it } from 'vitest';
import {
  MAX_SKILL_MARKDOWN_BYTES,
  deriveSkillSlug,
  parseSkillMarkdown,
  validateAndReadSkillMarkdownFiles,
} from '../lib/skillMarkdown';

describe('parseSkillMarkdown and file guards', () => {
  it('parses frontmatter with name and description and trims body instructions', () => {
    const md = [
      '---',
      'name: Security Auditor',
      'description: Reviews pull requests for OWASP risks',
      '---',
      '',
      'Always inspect authentication and authorization boundaries first.',
      '',
    ].join('\n');

    const res = parseSkillMarkdown(md, 'security.md');
    expect(res.metadataFound).toBe(true);
    expect(res.malformedFrontmatter).toBe(false);
    expect(res.name).toBe('Security Auditor');
    expect(res.slug).toBe('security-auditor');
    expect(res.description).toBe('Reviews pull requests for OWASP risks');
    expect(res.content).toBe('Always inspect authentication and authorization boundaries first.');
    expect(res.unknownKeys).toEqual([]);
    expect(res.notice).toBeNull();
  });

  it('parses single-quoted and double-quoted frontmatter values cleanly', () => {
    const md = [
      '---',
      'name: "SQL: Query Optimizer"',
      "description: 'Improves PostgreSQL & SQLite ''EXPLAIN'' plans'",
      '---',
      'Check missing indexes before rewriting joins.',
    ].join('\n');

    const res = parseSkillMarkdown(md, 'sql.md');
    expect(res.metadataFound).toBe(true);
    expect(res.name).toBe('SQL: Query Optimizer');
    expect(res.slug).toBe('sql-query-optimizer');
    expect(res.description).toBe("Improves PostgreSQL & SQLite 'EXPLAIN' plans");
    expect(res.content).toBe('Check missing indexes before rewriting joins.');
  });

  it('supports multi-line > (folded) and | (literal) description forms', () => {
    const folded = [
      '---',
      'name: Folded Skill',
      'description: >',
      '  First line of summary',
      '  second line of summary.',
      '',
      '  Second paragraph here.',
      '---',
      'Follow the summary.',
    ].join('\n');

    const resFolded = parseSkillMarkdown(folded, 'folded.md');
    expect(resFolded.description).toBe(
      'First line of summary second line of summary.\n\nSecond paragraph here.'
    );

    const literal = [
      '---',
      'name: Literal Skill',
      'description: |',
      '  Line one.',
      '  Line two.',
      '---',
      'Follow verbatim.',
    ].join('\n');

    const resLiteral = parseSkillMarkdown(literal, 'literal.md');
    expect(resLiteral.description).toBe('Line one.\nLine two.');
  });

  it('derives name from filename and puts full file into instructions when no frontmatter exists', () => {
    const md = '# Domain Rules\n\nUse structured outputs only.';
    const res = parseSkillMarkdown(md, 'api_style-guide.md');
    expect(res.metadataFound).toBe(false);
    expect(res.malformedFrontmatter).toBe(false);
    expect(res.name).toBe('api style guide');
    expect(res.slug).toBe('api-style-guide');
    expect(res.description).toBe('');
    expect(res.content).toBe('# Domain Rules\n\nUse structured outputs only.');
    expect(res.notice?.toLowerCase()).toContain('no frontmatter');
  });

  it('falls back safely when frontmatter is malformed (unclosed or invalid YAML)', () => {
    const unclosed = '---\nname: Unclosed\nJust instructions without closing delimiter.';
    const resUnclosed = parseSkillMarkdown(unclosed, 'broken-skill.md');
    expect(resUnclosed.metadataFound).toBe(false);
    expect(resUnclosed.malformedFrontmatter).toBe(true);
    expect(resUnclosed.name).toBe('broken skill');
    expect(resUnclosed.content).toBe(unclosed.trim());
    expect(resUnclosed.notice?.toLowerCase()).toContain('malformed');

    const invalidLine = '---\nthis is not valid key value syntax\n---\nActual prompt.';
    const resInvalid = parseSkillMarkdown(invalidLine, 'weird.markdown');
    expect(resInvalid.metadataFound).toBe(false);
    expect(resInvalid.malformedFrontmatter).toBe(true);
    expect(resInvalid.name).toBe('weird');
    expect(resInvalid.content).toBe(invalidLine.trim());
  });

  it('ignores unknown frontmatter keys and lists them in unknownKeys and notice', () => {
    const md = [
      '---',
      'name: Strict Tester',
      'author: Jane Doe',
      'version: 2.1.0',
      'tags: security, qa',
      'description: Test helper',
      '---',
      'Write edge-case unit tests first.',
    ].join('\n');

    const res = parseSkillMarkdown(md, 'strict.md');
    expect(res.metadataFound).toBe(true);
    expect(res.name).toBe('Strict Tester');
    expect(res.description).toBe('Test helper');
    expect(res.unknownKeys).toEqual(['author', 'version', 'tags']);
    expect(res.notice).toContain('author');
    expect(res.notice).toContain('version');
    expect(res.notice).toContain('tags');
  });

  it('handles empty body after frontmatter without crashing', () => {
    const md = '---\nname: Empty Prompt\ndescription: Metadata only\n---\n   \n  ';
    const res = parseSkillMarkdown(md, 'empty.md');
    expect(res.metadataFound).toBe(true);
    expect(res.name).toBe('Empty Prompt');
    expect(res.content).toBe('');
  });

  it('normalizes Windows CRLF line endings and UTF-8 BOM', () => {
    const md = '\uFEFF---\r\nname: Windows Skill\r\ndescription: CRLF test\r\n---\r\nLine 1\r\nLine 2\r\n';
    const res = parseSkillMarkdown(md, 'windows.md');
    expect(res.metadataFound).toBe(true);
    expect(res.name).toBe('Windows Skill');
    expect(res.description).toBe('CRLF test');
    expect(res.content).toBe('Line 1\nLine 2');
  });

  it('preserves very long instructions completely without silent truncation', () => {
    const longBody = 'A'.repeat(60_000);
    const md = `---\nname: Long Skill\n---\n${longBody}`;
    const res = parseSkillMarkdown(md, 'long.md');
    expect(res.content.length).toBe(60_000);
    expect(res.content).toBe(longBody);
  });

  it('cleans up names needing slug sanitization with project slug rules', () => {
    expect(deriveSkillSlug('  ---C++ / Rust & TS Expert!!!--- ')).toBe('c-rust-ts-expert');
    expect(deriveSkillSlug('my_custom-skill_01')).toBe('my-custom-skill-01');

    const res = parseSkillMarkdown('---\nname: "!!! React 18 & Fastify (v5) ???"\n---\nUse hooks.', 'x.md');
    expect(res.slug).toBe('react-18-fastify-v5');
  });

  it('rejects non-md, multiple, oversized (>256 KB), invalid UTF-8, and null-byte files', async () => {
    const makeMockFile = (bytes: Uint8Array, name: string, type = 'text/markdown') =>
      ({
        name,
        type,
        size: bytes.byteLength,
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      }) as unknown as File;

    const multi = await validateAndReadSkillMarkdownFiles([
      makeMockFile(new Uint8Array([97]), 'a.md'),
      makeMockFile(new Uint8Array([98]), 'b.md'),
    ]);
    expect(multi.ok).toBe(false);

    const wrongExt = await validateAndReadSkillMarkdownFiles([
      makeMockFile(new TextEncoder().encode('# Hello'), 'notes.txt', 'text/plain'),
    ]);
    expect(wrongExt.ok).toBe(false);

    const oversized = await validateAndReadSkillMarkdownFiles([
      makeMockFile(new Uint8Array(MAX_SKILL_MARKDOWN_BYTES + 1).fill(65), 'huge.md'),
    ]);
    expect(oversized.ok).toBe(false);

    const invalidUtf8 = await validateAndReadSkillMarkdownFiles([
      makeMockFile(new Uint8Array([0xff, 0xfe, 0xfd]), 'bad-utf8.md'),
    ]);
    expect(invalidUtf8.ok).toBe(false);

    const nullByte = await validateAndReadSkillMarkdownFiles([
      makeMockFile(new TextEncoder().encode('hello\0world'), 'null.md'),
    ]);
    expect(nullByte.ok).toBe(false);
  });
});
