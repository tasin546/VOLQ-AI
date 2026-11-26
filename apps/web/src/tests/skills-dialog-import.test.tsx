import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '../components/ui/Primitives';

describe('Skills Create/Edit Dialog and .md Import UI', () => {
  it('renders fixed Cancel and Create Skill footer buttons (and Save changes when editing)', async () => {
    const mod = await import('../components/settings/sections/SkillsSettingsSection');
    const SkillEditorDialogContent = (
      mod as unknown as {
        SkillEditorDialogContent?: React.FC<Record<string, unknown>>;
      }
    ).SkillEditorDialogContent;
    expect(SkillEditorDialogContent).toBeDefined();
    const EditorBody = SkillEditorDialogContent!;

    const createHtml = ReactDOMServer.renderToStaticMarkup(
      <TooltipProvider>
        <EditorBody
          draft={{
            name: '',
            slug: '',
            description: '',
            content: '',
            shared: false,
            enabled: true,
          }}
          baselineDraft={{
            name: '',
            slug: '',
            description: '',
            content: '',
            shared: false,
            enabled: true,
          }}
          maxSkillTokens={10000}
          canShareSkill={true}
          saving={false}
          touchedFields={{}}
          submitAttempted={false}
          serverError={null}
          importNotice={null}
          importError={null}
          onDraftChange={() => {}}
          onBlurField={() => {}}
          onCancel={() => {}}
          onSubmit={() => {}}
          onTriggerImport={() => {}}
        />
      </TooltipProvider>
    );

    expect(createHtml).toContain('Cancel');
    expect(createHtml).toContain('Create Skill');
    expect(createHtml).toContain('overflow-y-auto');
    expect(createHtml).toContain('min-h-0');
    expect(createHtml).toContain('accept=".md,.markdown,text/markdown"');

    // Primary button must be disabled while required fields are empty
    expect(createHtml).toMatch(/<button[^>]*disabled=""[^>]*>Create Skill<\/button>/);

    const editHtml = ReactDOMServer.renderToStaticMarkup(
      <TooltipProvider>
        <EditorBody
          draft={{
            id: 'skill-1',
            name: 'Code Review',
            slug: 'code-review',
            description: 'Reviews diffs',
            content: 'Inspect every edge case.',
            shared: false,
            enabled: true,
          }}
          baselineDraft={{
            id: 'skill-1',
            name: 'Code Review',
            slug: 'code-review',
            description: 'Reviews diffs',
            content: 'Inspect every edge case.',
            shared: false,
            enabled: true,
          }}
          maxSkillTokens={10000}
          canShareSkill={true}
          saving={false}
          touchedFields={{}}
          submitAttempted={false}
          serverError={null}
          importNotice={null}
          importError={null}
          onDraftChange={() => {}}
          onBlurField={() => {}}
          onCancel={() => {}}
          onSubmit={() => {}}
          onTriggerImport={() => {}}
        />
      </TooltipProvider>
    );
    expect(editHtml).toContain('Save changes');
    expect(editHtml).not.toMatch(/<button[^>]*disabled=""[^>]*>Save changes<\/button>/);
  });

  it('shows inline field validation errors with aria-invalid and over-limit token error without truncating', async () => {
    const mod = await import('../components/settings/sections/SkillsSettingsSection');
    const SkillEditorDialogContent = (
      mod as unknown as {
        SkillEditorDialogContent?: React.FC<Record<string, unknown>>;
      }
    ).SkillEditorDialogContent;
    expect(SkillEditorDialogContent).toBeDefined();
    const EditorBody = SkillEditorDialogContent!;

    const longInstructions = 'X'.repeat(400); // ~100 tokens > limit 50
    const html = ReactDOMServer.renderToStaticMarkup(
      <TooltipProvider>
        <EditorBody
          draft={{
            name: 'Imported Long Skill',
            slug: 'bad slug!!',
            description: '',
            content: longInstructions,
            shared: false,
            enabled: true,
          }}
          baselineDraft={{
            name: '',
            slug: '',
            description: '',
            content: '',
            shared: false,
            enabled: true,
          }}
          maxSkillTokens={50}
          canShareSkill={false}
          saving={false}
          touchedFields={{ slug: true, content: true }}
          submitAttempted={true}
          serverError={null}
          importNotice={null}
          importError={null}
          onDraftChange={() => {}}
          onBlurField={() => {}}
          onCancel={() => {}}
          onSubmit={() => {}}
          onTriggerImport={() => {}}
        />
      </TooltipProvider>
    );

    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('~100 tokens');
    expect(html).toContain('100');
    expect(html).toContain('50');
    expect(html).toContain(longInstructions);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Create Skill<\/button>/);
  });

  it('detects unsaved edits so a second import triggers confirmation', async () => {
    const mod = await import('../components/settings/sections/SkillsSettingsSection');
    const hasUnsavedSkillEdits = (
      mod as unknown as {
        hasUnsavedSkillEdits?: (
          draft: Record<string, unknown>,
          baseline: Record<string, unknown>
        ) => boolean;
      }
    ).hasUnsavedSkillEdits;
    expect(hasUnsavedSkillEdits).toBeDefined();

    const empty = {
      name: '',
      slug: '',
      description: '',
      content: '',
      shared: false,
      enabled: true,
    };
    expect(hasUnsavedSkillEdits!(empty, empty)).toBe(false);
    expect(hasUnsavedSkillEdits!({ ...empty, name: 'Edited' }, empty)).toBe(true);
    expect(hasUnsavedSkillEdits!({ ...empty, content: 'Some prompt' }, empty)).toBe(true);

    const sectionSrc = (await import('node:fs')).readFileSync(
      new URL('../components/settings/sections/SkillsSettingsSection.tsx', import.meta.url),
      'utf8'
    );
    expect(sectionSrc).toContain('accept={SKILL_MARKDOWN_ACCEPT}');
    expect(sectionSrc).toContain('pendingImport');
  });
});
