export const MAX_SKILL_MARKDOWN_BYTES = 256 * 1024;
export const SKILL_MARKDOWN_ACCEPT = '.md,.markdown,text/markdown';
export const SKILL_SLUG_REGEX = /^[a-z0-9_-]+$/i;

export interface ParsedSkillMarkdown {
  name: string;
  slug: string;
  description: string;
  content: string;
  metadataFound: boolean;
  malformedFrontmatter: boolean;
  unknownKeys: string[];
  notice: string | null;
}

export type SkillFileReadResult =
  | { ok: true; text: string; filename: string }
  | { ok: false; error: string };

/**
 * Derive a valid skill slug from a human name using the project's slug rules
 * (`/^[a-z0-9_-]+$/i`), stripping leading/trailing hyphens cleanly.
 */
export function deriveSkillSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

/** Validate a skill slug against the server's slug constraints. */
export function isValidSkillSlug(slug: string): boolean {
  const trimmed = slug.trim();
  return trimmed.length >= 1 && trimmed.length <= 100 && SKILL_SLUG_REGEX.test(trimmed);
}

/** Derive a readable fallback skill name from a Markdown filename. */
export function deriveSkillNameFromFilename(filename: string): string {
  const base = (filename.split(/[/\\]/).pop() ?? '').replace(/\.(md|markdown)$/i, '');
  const cleaned = base.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'Imported Skill').slice(0, 100);
}

function unquoteDouble(raw: string): { ok: boolean; value: string } {
  let out = '';
  let i = 1;
  while (i < raw.length) {
    const ch = raw[i]!;
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1]!;
      if (next === 'n') out += '\n';
      else if (next === 'r') out += '\r';
      else if (next === 't') out += '\t';
      else out += next;
      i += 2;
      continue;
    }
    if (ch === '"') {
      const rest = raw.slice(i + 1).trim();
      if (rest === '' || rest.startsWith('#')) {
        return { ok: true, value: out };
      }
      return { ok: false, value: '' };
    }
    out += ch;
    i += 1;
  }
  return { ok: false, value: '' };
}

function unquoteSingle(raw: string): { ok: boolean; value: string } {
  let out = '';
  let i = 1;
  while (i < raw.length) {
    const ch = raw[i]!;
    if (ch === "'") {
      if (raw[i + 1] === "'") {
        out += "'";
        i += 2;
        continue;
      }
      const rest = raw.slice(i + 1).trim();
      if (rest === '' || rest.startsWith('#')) {
        return { ok: true, value: out };
      }
      return { ok: false, value: '' };
    }
    out += ch;
    i += 1;
  }
  return { ok: false, value: '' };
}

function foldBlockScalar(lines: string[], mode: '|' | '>'): string {
  const nonEmptyIndents = lines
    .filter((l) => l.trim().length > 0)
    .map((l) => l.match(/^[ \t]*/)![0].length);
  const minIndent = nonEmptyIndents.length > 0 ? Math.min(...nonEmptyIndents) : 0;

  const stripped = lines.map((l) => (l.trim().length === 0 ? '' : l.slice(minIndent)));
  while (stripped.length > 0 && stripped[0] === '') stripped.shift();
  while (stripped.length > 0 && stripped[stripped.length - 1] === '') stripped.pop();

  if (mode === '|') {
    return stripped.join('\n');
  }

  // Folded (`>`): fold single newlines within a paragraph into spaces; preserve blank lines.
  const paragraphs: string[] = [];
  let current: string[] = [];
  for (const line of stripped) {
    if (line === '') {
      if (current.length > 0) {
        paragraphs.push(current.join(' '));
        current = [];
      }
    } else {
      current.push(line.trim());
    }
  }
  if (current.length > 0) {
    paragraphs.push(current.join(' '));
  }
  return paragraphs.join('\n\n');
}

function parseFrontmatterLines(
  frontLines: string[]
): { ok: true; values: Record<string, string>; keysOrder: string[] } | { ok: false } {
  const values: Record<string, string> = {};
  const keysOrder: string[] = [];

  let i = 0;
  while (i < frontLines.length) {
    const rawLine = frontLines[i]!;
    const trimmed = rawLine.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      i += 1;
      continue;
    }

    const match = rawLine.match(/^([A-Za-z0-9_-]+)[ \t]*:[ \t]*(.*)$/);
    if (!match) {
      return { ok: false };
    }

    const key = match[1]!;
    const rest = match[2]!.trim();

    let parsedValue = '';
    const blockMatch = rest.match(/^([|>])(?:[+-]|\d+[+-]?|[+-]\d+)?(?:[ \t]+#.*)?$/);

    if (blockMatch) {
      const mode = blockMatch[1] as '|' | '>';
      const blockLines: string[] = [];
      i += 1;
      while (i < frontLines.length) {
        const nextLine = frontLines[i]!;
        if (nextLine.trim() === '' || /^[ \t]+/.test(nextLine)) {
          blockLines.push(nextLine);
          i += 1;
        } else {
          break;
        }
      }
      parsedValue = foldBlockScalar(blockLines, mode);
    } else if (rest.startsWith('"')) {
      const q = unquoteDouble(rest);
      if (!q.ok) return { ok: false };
      parsedValue = q.value;
      i += 1;
    } else if (rest.startsWith("'")) {
      const q = unquoteSingle(rest);
      if (!q.ok) return { ok: false };
      parsedValue = q.value;
      i += 1;
    } else {
      parsedValue = rest.replace(/[ \t]+#.*$/, '').trim();
      i += 1;
    }

    const lower = key.toLowerCase();
    values[lower] = parsedValue;
    if (!keysOrder.some((k) => k.toLowerCase() === lower)) {
      keysOrder.push(key);
    }
  }

  return { ok: true, values, keysOrder };
}

/**
 * Pure parser converting plain-text Markdown (with optional YAML-style frontmatter)
 * into skill editor fields without HTML rendering, network calls, or silent truncation.
 */
export function parseSkillMarkdown(text: string, filename: string): ParsedSkillMarkdown {
  const withoutBom = text.startsWith('\uFEFF') ? text.slice(1) : text;
  const normalized = withoutBom.replace(/\r\n?/g, '\n').replace(/\0/g, '');
  const lines = normalized.split('\n');

  const fallbackName = deriveSkillNameFromFilename(filename);
  const fallbackSlug = deriveSkillSlug(fallbackName);

  if (lines.length === 0 || !/^---[ \t]*$/.test(lines[0]!)) {
    return {
      name: fallbackName,
      slug: fallbackSlug,
      description: '',
      content: normalized.trim(),
      metadataFound: false,
      malformedFrontmatter: false,
      unknownKeys: [],
      notice:
        'No frontmatter metadata found; imported whole file as instructions and derived name from filename.',
    };
  }

  let endIdx = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (/^(?:---|\.\.\.)[ \t]*$/.test(lines[i]!)) {
      endIdx = i;
      break;
    }
  }

  if (endIdx === -1) {
    return {
      name: fallbackName,
      slug: fallbackSlug,
      description: '',
      content: normalized.trim(),
      metadataFound: false,
      malformedFrontmatter: true,
      unknownKeys: [],
      notice:
        'Frontmatter block was malformed (missing closing ---); imported whole file as instructions and derived name from filename.',
    };
  }

  const parsedFm = parseFrontmatterLines(lines.slice(1, endIdx));
  if (!parsedFm.ok) {
    return {
      name: fallbackName,
      slug: fallbackSlug,
      description: '',
      content: normalized.trim(),
      metadataFound: false,
      malformedFrontmatter: true,
      unknownKeys: [],
      notice:
        'Frontmatter metadata could not be parsed; imported whole file as instructions and derived name from filename.',
    };
  }

  const rawName = (parsedFm.values.name ?? '').trim();
  const hasName = rawName.length > 0;
  const name = (hasName ? rawName : fallbackName).slice(0, 100);
  const description = (parsedFm.values.description ?? '').trim().slice(0, 500);
  const slug = deriveSkillSlug(name);
  const content = lines.slice(endIdx + 1).join('\n').trim();

  const unknownKeys = parsedFm.keysOrder.filter((k) => {
    const l = k.toLowerCase();
    return l !== 'name' && l !== 'description';
  });

  const noticeParts: string[] = [];
  if (!hasName) {
    noticeParts.push('No name found in frontmatter; derived name from filename.');
  }
  if (unknownKeys.length > 0) {
    noticeParts.push(`Ignored unknown frontmatter keys: ${unknownKeys.join(', ')}.`);
  }

  return {
    name,
    slug,
    description,
    content,
    metadataFound: true,
    malformedFrontmatter: false,
    unknownKeys,
    notice: noticeParts.length > 0 ? noticeParts.join(' ') : null,
  };
}

/**
 * Validate a dropped or selected Markdown file client-side:
 * single file only, `.md` / `.markdown` extension, <= 256 KB, valid UTF-8, no null bytes.
 */
export async function validateAndReadSkillMarkdownFiles(
  files: FileList | File[]
): Promise<SkillFileReadResult> {
  const list = Array.from(files);
  if (list.length === 0) {
    return { ok: false, error: 'Please select a .md file to import.' };
  }
  if (list.length > 1) {
    return { ok: false, error: 'Please select or drop only a single .md file at a time.' };
  }

  const file = list[0]!;
  if (!/\.(md|markdown)$/i.test(file.name)) {
    return { ok: false, error: 'Only Markdown (.md or .markdown) files can be imported.' };
  }

  if (file.size > MAX_SKILL_MARKDOWN_BYTES) {
    const sizeKb = Math.ceil(file.size / 1024);
    return {
      ok: false,
      error: `File is too large (${sizeKb.toLocaleString()} KB). Maximum supported size is 256 KB.`,
    };
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return { ok: false, error: 'Failed to read the selected file.' };
  }

  if (buffer.byteLength > MAX_SKILL_MARKDOWN_BYTES) {
    const sizeKb = Math.ceil(buffer.byteLength / 1024);
    return {
      ok: false,
      error: `File is too large (${sizeKb.toLocaleString()} KB). Maximum supported size is 256 KB.`,
    };
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return { ok: false, error: 'File must be valid UTF-8 encoded text.' };
  }

  if (text.includes('\0')) {
    return { ok: false, error: 'File contains null bytes and cannot be imported.' };
  }

  return { ok: true, text, filename: file.name };
}
