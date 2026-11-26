import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Edit2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button, ConfirmDialog, DialogModal, Input, Switch, Textarea } from '../../ui/Primitives';
import { apiFetch } from '../../../lib/api';
import {
  SKILL_MARKDOWN_ACCEPT,
  type ParsedSkillMarkdown,
  deriveSkillSlug,
  isValidSkillSlug,
  parseSkillMarkdown,
  validateAndReadSkillMarkdownFiles,
} from '../../../lib/skillMarkdown';
import { useAuthStore } from '../../../stores/authStore';
import { useUiStore } from '../../../stores/uiStore';

export interface SkillItem {
  id: string;
  ownerUserId: string | null;
  isOwner: boolean;
  slug: string;
  name: string;
  description: string;
  content: string;
  tokenEstimate: number;
  version: number;
  enabled: boolean;
  shared: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SkillDraft {
  id?: string;
  name: string;
  slug: string;
  description: string;
  content: string;
  shared: boolean;
  enabled: boolean;
}

export type SkillFieldKey = 'name' | 'slug' | 'description' | 'content';

export interface SkillValidationResult {
  nameError: string | null;
  slugError: string | null;
  descriptionError: string | null;
  contentError: string | null;
  tokenEstimate: number;
  isValid: boolean;
}

export const emptyDraft: SkillDraft = {
  name: '',
  slug: '',
  description: '',
  content: '',
  shared: false,
  enabled: true,
};

export function validateSkillDraft(
  draft: SkillDraft,
  maxSkillTokens: number
): SkillValidationResult {
  const trimmedName = draft.name.trim();
  const trimmedSlug = draft.slug.trim();
  const trimmedDesc = draft.description.trim();
  const trimmedContent = draft.content.trim();
  const tokenEstimate = Math.ceil((draft.content?.length || 0) / 4);

  const nameError = !trimmedName
    ? 'Skill name is required.'
    : trimmedName.length > 100
      ? 'Skill name must be 100 characters or fewer.'
      : null;

  const slugError = !trimmedSlug
    ? 'Slug identifier is required.'
    : trimmedSlug.length > 100
      ? 'Slug identifier must be 100 characters or fewer.'
      : !isValidSkillSlug(trimmedSlug)
        ? 'Slug must use letters, numbers, hyphens (-), or underscores (_).'
        : null;

  const descriptionError =
    trimmedDesc.length > 500 ? 'Description must be 500 characters or fewer.' : null;

  const contentError = !trimmedContent
    ? 'Instructions are required.'
    : tokenEstimate > maxSkillTokens
      ? `Instructions exceed max token limit (${tokenEstimate.toLocaleString()} > ${maxSkillTokens.toLocaleString()} tokens).`
      : null;

  return {
    nameError,
    slugError,
    descriptionError,
    contentError,
    tokenEstimate,
    isValid: !nameError && !slugError && !descriptionError && !contentError,
  };
}

export function hasUnsavedSkillEdits(draft: SkillDraft, baseline: SkillDraft): boolean {
  return (
    draft.name !== baseline.name ||
    draft.slug !== baseline.slug ||
    draft.description !== baseline.description ||
    draft.content !== baseline.content ||
    draft.shared !== baseline.shared ||
    draft.enabled !== baseline.enabled
  );
}

export interface SkillEditorDialogContentProps {
  draft: SkillDraft;
  baselineDraft: SkillDraft;
  maxSkillTokens: number;
  canShareSkill: boolean;
  saving: boolean;
  touchedFields: Partial<Record<SkillFieldKey, boolean>>;
  submitAttempted: boolean;
  serverError: string | null;
  importNotice: string | null;
  importError: string | null;
  dragActive?: boolean;
  nameInputRef?: React.RefObject<HTMLInputElement>;
  onDraftChange: (updater: (prev: SkillDraft) => SkillDraft, field?: SkillFieldKey) => void;
  onBlurField: (field: SkillFieldKey) => void;
  onCancel: () => void;
  onSubmit: () => void;
  onTriggerImport?: () => void;
  onFilesSelected?: (files: FileList | File[]) => void;
  onDragOver?: (e: React.DragEvent<HTMLFormElement>) => void;
  onDragLeave?: (e: React.DragEvent<HTMLFormElement>) => void;
  onDrop?: (e: React.DragEvent<HTMLFormElement>) => void;
}

export const SkillEditorDialogContent: React.FC<SkillEditorDialogContentProps> = ({
  draft,
  maxSkillTokens,
  canShareSkill,
  saving,
  touchedFields,
  submitAttempted,
  serverError,
  importNotice,
  importError,
  dragActive = false,
  nameInputRef,
  onDraftChange,
  onBlurField,
  onCancel,
  onSubmit,
  onTriggerImport,
  onFilesSelected,
  onDragOver,
  onDragLeave,
  onDrop,
}) => {
  const internalFileInputRef = useRef<HTMLInputElement>(null);
  const validation = validateSkillDraft(draft, maxSkillTokens);
  const showNameError = Boolean(validation.nameError && (touchedFields.name || submitAttempted));
  const showSlugError = Boolean(validation.slugError && (touchedFields.slug || submitAttempted));
  const showDescError = Boolean(
    validation.descriptionError && (touchedFields.description || submitAttempted)
  );
  const showContentError = Boolean(
    validation.contentError && (touchedFields.content || submitAttempted)
  );
  const isOverLimit = validation.tokenEstimate > maxSkillTokens;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      noValidate
      className={`flex flex-col flex-1 min-h-0 ${
        dragActive ? 'ring-2 ring-inset ring-[var(--accent)]' : ''
      }`}
    >
      {!draft.id && (
        <div className="shrink-0 px-5 py-2.5 border-b border-[var(--border)] bg-[var(--surface)]/70 flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs text-[var(--text-muted)]">
            Import a Markdown <span className="font-mono">.md</span> skill or drop a file anywhere in
            this dialog.
          </span>
          <input
            ref={internalFileInputRef}
            type="file"
            accept={SKILL_MARKDOWN_ACCEPT}
            aria-label="Choose markdown skill file inside dialog"
            className="hidden"
            tabIndex={-1}
            onChange={(e) => {
              const files = e.target.files;
              if (files && files.length > 0 && onFilesSelected) {
                onFilesSelected(files);
              }
              e.target.value = '';
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-label="Import skill from markdown file"
            onClick={() => {
              if (onTriggerImport) onTriggerImport();
              else internalFileInputRef.current?.click();
            }}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import .md
          </Button>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3.5">
        {importError && (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--status-error)]/35 bg-[var(--status-error-soft)] px-3 py-2 flex items-start gap-2 text-xs text-[var(--status-error)]"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{importError}</span>
          </div>
        )}

        {importNotice && (
          <div
            role="status"
            className="rounded-[var(--radius-md)] border border-[var(--status-warning)]/35 bg-[var(--status-warning-soft)] px-3 py-2 text-xs text-[var(--text)]"
          >
            {importNotice}
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--status-error)]/35 bg-[var(--status-error-soft)] px-3 py-2 flex items-start gap-2 text-xs text-[var(--status-error)]"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
          <div>
            <label
              htmlFor="skill-name-input"
              className="block text-xs font-medium text-[var(--text-2)] mb-1"
            >
              Skill Name
            </label>
            <Input
              ref={nameInputRef}
              id="skill-name-input"
              value={draft.name}
              aria-invalid={showNameError || undefined}
              aria-describedby={showNameError ? 'skill-name-error' : undefined}
              onBlur={() => onBlurField('name')}
              onChange={(e) => {
                const val = e.target.value;
                onDraftChange((prev) => ({
                  ...prev,
                  name: val,
                  slug:
                    !prev.id && (!prev.slug || prev.slug === deriveSkillSlug(prev.name))
                      ? deriveSkillSlug(val)
                      : prev.slug,
                }), 'name');
              }}
              placeholder="e.g. Code Reviewer"
              className={`text-xs ${showNameError ? 'border-[var(--status-error)]' : ''}`}
            />
            {showNameError && (
              <p id="skill-name-error" className="mt-1 text-[11px] text-[var(--status-error)]">
                {validation.nameError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="skill-slug-input"
              className="block text-xs font-medium text-[var(--text-2)] mb-1"
            >
              Slug identifier
            </label>
            <Input
              id="skill-slug-input"
              value={draft.slug}
              aria-invalid={showSlugError || undefined}
              aria-describedby={showSlugError ? 'skill-slug-error' : undefined}
              onBlur={() => onBlurField('slug')}
              onChange={(e) =>
                onDraftChange(
                  (prev) => ({ ...prev, slug: e.target.value.toLowerCase() }),
                  'slug'
                )
              }
              placeholder="code-reviewer"
              className={`text-xs font-mono ${showSlugError ? 'border-[var(--status-error)]' : ''}`}
            />
            {showSlugError && (
              <p id="skill-slug-error" className="mt-1 text-[11px] text-[var(--status-error)]">
                {validation.slugError}
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0">
          <label
            htmlFor="skill-description-input"
            className="block text-xs font-medium text-[var(--text-2)] mb-1"
          >
            Short Description (Optional)
          </label>
          <Input
            id="skill-description-input"
            value={draft.description}
            aria-invalid={showDescError || undefined}
            aria-describedby={showDescError ? 'skill-description-error' : undefined}
            onBlur={() => onBlurField('description')}
            onChange={(e) =>
              onDraftChange((prev) => ({ ...prev, description: e.target.value }), 'description')
            }
            placeholder="What this skill helps the AI accomplish..."
            className={`text-xs ${showDescError ? 'border-[var(--status-error)]' : ''}`}
          />
          {showDescError && (
            <p id="skill-description-error" className="mt-1 text-[11px] text-[var(--status-error)]">
              {validation.descriptionError}
            </p>
          )}
        </div>

        <div className="flex-1 flex flex-col min-h-[168px]">
          <div className="flex items-center justify-between mb-1 gap-2">
            <label
              htmlFor="skill-content-input"
              className="block text-xs font-medium text-[var(--text-2)]"
            >
              Instructions & System Prompt
            </label>
            <span
              className={`text-[11px] font-mono ${
                isOverLimit ? 'text-[var(--status-error)] font-semibold' : 'text-[var(--text-muted)]'
              }`}
            >
              ~{validation.tokenEstimate} tokens
            </span>
          </div>
          <Textarea
            id="skill-content-input"
            rows={6}
            value={draft.content}
            aria-invalid={showContentError || undefined}
            aria-describedby={showContentError ? 'skill-content-error' : undefined}
            onBlur={() => onBlurField('content')}
            onChange={(e) =>
              onDraftChange((prev) => ({ ...prev, content: e.target.value }), 'content')
            }
            placeholder="You are an expert code reviewer. Analyze code for security vulnerabilities, edge cases, and performance optimizations..."
            className={`font-mono text-xs leading-relaxed flex-1 min-h-[140px] resize-y ${
              showContentError ? 'border-[var(--status-error)]' : ''
            }`}
          />
          {showContentError && (
            <p id="skill-content-error" className="mt-1 text-[11px] text-[var(--status-error)]">
              {validation.contentError}
            </p>
          )}
        </div>

        <div className="shrink-0 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[var(--text)]">Enable Skill</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Active skills are injected into the context of conversation completions.
              </div>
            </div>
            <Switch
              id="skill-enabled-switch"
              aria-label="Enable skill"
              checked={draft.enabled}
              onCheckedChange={(val) => onDraftChange((prev) => ({ ...prev, enabled: val }))}
            />
          </div>

          {canShareSkill && (
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
              <div>
                <div className="text-xs font-medium text-[var(--text)]">Shared instance skill</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Available instance-wide to all registered users.
                </div>
              </div>
              <Switch
                id="skill-shared-switch"
                aria-label="Shared instance skill"
                checked={draft.shared}
                onCheckedChange={(val) => onDraftChange((prev) => ({ ...prev, shared: val }))}
              />
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-raised)] [data-theme='amoled']:bg-[#0B0B0B]">
        <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={saving || !validation.isValid}
        >
          {saving ? 'Saving...' : draft.id ? 'Save changes' : 'Create Skill'}
        </Button>
      </div>
    </form>
  );
};

interface SkillLimitsInfo {
  maxSkillTokens: number;
  maxSkillsPerUser: number;
  maxSkillsPerMessage: number;
  allowUserSharing: boolean;
}

const DEFAULT_LIMITS: SkillLimitsInfo = {
  maxSkillTokens: 10000,
  maxSkillsPerUser: 50,
  maxSkillsPerMessage: 3,
  allowUserSharing: false,
};

export const SkillsSettingsSection: React.FC = () => {
  const pushToast = useUiStore((s) => s.pushToast);
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';

  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [limits, setLimits] = useState<SkillLimitsInfo>(DEFAULT_LIMITS);
  const [limitsDraft, setLimitsDraft] = useState<SkillLimitsInfo>(DEFAULT_LIMITS);
  const [savingLimits, setSavingLimits] = useState(false);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<SkillDraft>(emptyDraft);
  const [baselineDraft, setBaselineDraft] = useState<SkillDraft>(emptyDraft);
  const [touchedFields, setTouchedFields] = useState<Partial<Record<SkillFieldKey, boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [headerImportError, setHeaderImportError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    parsed: ParsedSkillMarkdown;
    filename: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const headerFileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const loadSkills = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ skills: SkillItem[]; limits?: SkillLimitsInfo }>('/api/skills');
      setSkills(res.skills);
      if (res.limits) {
        setLimits(res.limits);
        setLimitsDraft(res.limits);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load skills', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const handleSaveLimits = async () => {
    setSavingLimits(true);
    try {
      const res = await apiFetch<{ limits: SkillLimitsInfo }>('/api/admin/skills/limits', {
        method: 'PUT',
        body: JSON.stringify(limitsDraft),
      });
      setLimits(res.limits);
      setLimitsDraft(res.limits);
      pushToast('Skill limits updated');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save limits', 'error');
    } finally {
      setSavingLimits(false);
    }
  };

  useEffect(() => {
    void loadSkills();
  }, [loadSkills]);

  const applyImportedMarkdown = useCallback((parsed: ParsedSkillMarkdown) => {
    setDraft({
      name: parsed.name,
      slug: parsed.slug,
      description: parsed.description,
      content: parsed.content,
      shared: false,
      enabled: true,
    });
    setBaselineDraft({ ...emptyDraft });
    setTouchedFields({
      name: true,
      slug: true,
      description: true,
      content: true,
    });
    setSubmitAttempted(false);
    setServerError(null);
    setImportError(null);
    setHeaderImportError(null);
    setImportNotice(parsed.notice);
    setEditorOpen(true);
  }, []);

  const handleImportFiles = useCallback(
    async (files: FileList | File[], source: 'header' | 'dialog') => {
      const readRes = await validateAndReadSkillMarkdownFiles(files);
      if (!readRes.ok) {
        if (source === 'dialog' || editorOpen) {
          setImportError(readRes.error);
        } else {
          setHeaderImportError(readRes.error);
        }
        pushToast(readRes.error, 'error');
        return;
      }

      const parsed = parseSkillMarkdown(readRes.text, readRes.filename);
      if (editorOpen && hasUnsavedSkillEdits(draft, baselineDraft)) {
        setImportError(null);
        setPendingImport({ parsed, filename: readRes.filename });
        return;
      }

      applyImportedMarkdown(parsed);
    },
    [applyImportedMarkdown, baselineDraft, draft, editorOpen, pushToast]
  );

  const handleOpenCreate = () => {
    setDraft({ ...emptyDraft });
    setBaselineDraft({ ...emptyDraft });
    setTouchedFields({});
    setSubmitAttempted(false);
    setServerError(null);
    setImportNotice(null);
    setImportError(null);
    setHeaderImportError(null);
    setEditorOpen(true);
  };

  const handleOpenEdit = (skill: SkillItem) => {
    const initial: SkillDraft = {
      id: skill.id,
      name: skill.name,
      slug: skill.slug,
      description: skill.description,
      content: skill.content,
      shared: skill.shared,
      enabled: skill.enabled,
    };
    setDraft(initial);
    setBaselineDraft(initial);
    setTouchedFields({});
    setSubmitAttempted(false);
    setServerError(null);
    setImportNotice(null);
    setImportError(null);
    setHeaderImportError(null);
    setEditorOpen(true);
  };

  const handleSave = async () => {
    setSubmitAttempted(true);
    setServerError(null);
    const validation = validateSkillDraft(draft, limits.maxSkillTokens);
    if (!validation.isValid) {
      return;
    }

    const slug = draft.slug.trim().toLowerCase();

    setSaving(true);
    try {
      if (draft.id) {
        await apiFetch(`/api/skills/${draft.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: draft.name.trim(),
            slug,
            description: draft.description.trim(),
            content: draft.content.trim(),
            shared: draft.shared,
            enabled: draft.enabled,
          }),
        });
        pushToast('Skill updated');
      } else {
        await apiFetch('/api/skills', {
          method: 'POST',
          body: JSON.stringify({
            name: draft.name.trim(),
            slug,
            description: draft.description.trim(),
            content: draft.content.trim(),
            shared: draft.shared,
            enabled: draft.enabled,
          }),
        });
        pushToast('Skill created');
      }
      setEditorOpen(false);
      await loadSkills();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save skill';
      setServerError(msg);
      pushToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (skill: SkillItem) => {
    try {
      await apiFetch(`/api/skills/${skill.id}/toggle`, { method: 'POST' });
      setSkills((prev) =>
        prev.map((s) => (s.id === skill.id ? { ...s, enabled: !s.enabled } : s))
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to toggle skill', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/skills/${id}`, { method: 'DELETE' });
      setSkills((prev) => prev.filter((s) => s.id !== id));
      pushToast('Skill deleted');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete skill', 'error');
    } finally {
      setDeleteConfirmId(null);
    }
  };

  const filteredSkills = skills.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.slug.toLowerCase().includes(search.toLowerCase()) ||
      s.description.toLowerCase().includes(search.toLowerCase())
  );

  const targetDeleteSkill = skills.find((s) => s.id === deleteConfirmId);
  const myOwnedCount = skills.filter((s) => s.isOwner).length;
  const canShareSkill = isAdmin || limits.allowUserSharing;

  return (
    <div className="space-y-4" data-setting-row="skills-section">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs text-[var(--text-muted)]">
            Create personal skills or toggle workspace skills injected into AI completions.
          </p>
          <p className="text-[11px] font-mono text-[var(--text-muted)]">
            Personal: {myOwnedCount} / {limits.maxSkillsPerUser} · Max {limits.maxSkillTokens.toLocaleString()} tokens/skill · Up to {limits.maxSkillsPerMessage}/message
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={headerFileInputRef}
            type="file"
            accept={SKILL_MARKDOWN_ACCEPT}
            aria-label="Choose markdown skill file"
            className="hidden"
            tabIndex={-1}
            onChange={(e) => {
              const files = e.target.files;
              if (files && files.length > 0) {
                void handleImportFiles(files, 'header');
              }
              e.target.value = '';
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-label="Import skill from markdown file"
            onClick={() => headerFileInputRef.current?.click()}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import .md
          </Button>
          <Button type="button" size="sm" variant="primary" onClick={handleOpenCreate}>
            <Plus className="w-4 h-4 mr-1.5" aria-hidden="true" />
            New Skill
          </Button>
        </div>
      </div>

      {headerImportError && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--status-error)]/35 bg-[var(--status-error-soft)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[var(--status-error)]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{headerImportError}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setHeaderImportError(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      {isAdmin && (
        <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text)]">Admin Skill Policy</span>
            <Button
              size="sm"
              variant="secondary"
              disabled={savingLimits}
              onClick={() => void handleSaveLimits()}
            >
              {savingLimits ? 'Saving...' : 'Save limits'}
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="limit-max-tokens" className="block text-[11px] text-[var(--text-muted)] mb-1">
                Max tokens/skill
              </label>
              <Input
                id="limit-max-tokens"
                type="number"
                min={10}
                max={100000}
                value={limitsDraft.maxSkillTokens}
                onChange={(e) =>
                  setLimitsDraft((p) => ({
                    ...p,
                    maxSkillTokens: Math.max(10, Number(e.target.value) || 10000),
                  }))
                }
                className="text-xs h-8"
              />
            </div>
            <div>
              <label htmlFor="limit-max-user" className="block text-[11px] text-[var(--text-muted)] mb-1">
                Max skills/user
              </label>
              <Input
                id="limit-max-user"
                type="number"
                min={1}
                max={500}
                value={limitsDraft.maxSkillsPerUser}
                onChange={(e) =>
                  setLimitsDraft((p) => ({
                    ...p,
                    maxSkillsPerUser: Math.max(1, Number(e.target.value) || 50),
                  }))
                }
                className="text-xs h-8"
              />
            </div>
            <div>
              <label htmlFor="limit-max-msg" className="block text-[11px] text-[var(--text-muted)] mb-1">
                Max skills/message
              </label>
              <Input
                id="limit-max-msg"
                type="number"
                min={1}
                max={20}
                value={limitsDraft.maxSkillsPerMessage}
                onChange={(e) =>
                  setLimitsDraft((p) => ({
                    ...p,
                    maxSkillsPerMessage: Math.max(1, Number(e.target.value) || 3),
                  }))
                }
                className="text-xs h-8"
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-[var(--text-2)]">Allow non-admin users to share skills</span>
            <Switch
              checked={limitsDraft.allowUserSharing}
              onCheckedChange={(val) => setLimitsDraft((p) => ({ ...p, allowUserSharing: val }))}
              aria-label="Allow user skill sharing"
            />
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search skills by name, slug or keyword..."
          className="pl-9 text-xs"
        />
      </div>

      {/* Skills List */}
      {loading && skills.length === 0 ? (
        <div className="p-8 text-center text-xs text-[var(--text-muted)]">Loading skills...</div>
      ) : filteredSkills.length === 0 ? (
        <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-[var(--text-muted)] mx-auto opacity-40" />
          <div className="text-sm font-medium text-[var(--text)]">No skills found</div>
          <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
            {search ? 'No skills match your search query.' : 'Create your first skill to inject domain knowledge, behavioral instructions, or custom rules into your chat models.'}
          </p>
          {!search && (
            <div className="pt-2">
              <Button size="sm" variant="secondary" onClick={handleOpenCreate}>
                <Plus className="w-4 h-4 mr-1.5" />
                Add Skill
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5">
          {filteredSkills.map((skill) => (
            <div
              key={skill.id}
              className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] p-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm text-[var(--text)] truncate">
                    {skill.name}
                  </span>
                  <code className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] border border-[var(--border)] text-[11px] font-mono text-[var(--accent)]">
                    @{skill.slug}
                  </code>
                  {skill.shared && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium border bg-[var(--surface-raised)] text-[var(--text-muted)] border-[var(--border)]">
                      Shared
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono text-[var(--text-muted)]">
                    ~{skill.tokenEstimate} tokens
                  </span>
                </div>
                {skill.description && (
                  <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                    {skill.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <Switch
                  checked={skill.enabled}
                  onCheckedChange={() => void handleToggle(skill)}
                  aria-label={`Toggle ${skill.name}`}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleOpenEdit(skill)}
                  aria-label={`Edit ${skill.name}`}
                  title="Edit skill"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </Button>
                {(skill.isOwner || isAdmin) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDeleteConfirmId(skill.id)}
                    className="text-[var(--status-error)] hover:bg-[var(--status-error-soft)]"
                    aria-label={`Delete ${skill.name}`}
                    title="Delete skill"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <DialogModal
        open={editorOpen}
        onOpenChange={(nextOpen) => {
          setEditorOpen(nextOpen);
          if (!nextOpen) {
            setDragActive(false);
          }
        }}
        title={draft.id ? 'Edit Skill' : 'Create New Skill'}
        description="Configure instructions and guidelines to inject into AI reasoning"
        maxWidthClass="max-w-xl"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          nameInputRef.current?.focus();
        }}
      >
        <SkillEditorDialogContent
          draft={draft}
          baselineDraft={baselineDraft}
          maxSkillTokens={limits.maxSkillTokens}
          canShareSkill={canShareSkill}
          saving={saving}
          touchedFields={touchedFields}
          submitAttempted={submitAttempted}
          serverError={serverError}
          importNotice={importNotice}
          importError={importError}
          dragActive={dragActive}
          nameInputRef={nameInputRef}
          onDraftChange={(updater, field) => {
            setDraft(updater);
            setServerError(null);
            if (field) {
              setTouchedFields((prev) => ({ ...prev, [field]: true }));
            }
          }}
          onBlurField={(field) => setTouchedFields((prev) => ({ ...prev, [field]: true }))}
          onCancel={() => setEditorOpen(false)}
          onSubmit={() => void handleSave()}
          onFilesSelected={(files) => void handleImportFiles(files, 'dialog')}
          onDragOver={(e) => {
            if (!draft.id) {
              e.preventDefault();
              setDragActive(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) {
              setDragActive(false);
            }
          }}
          onDrop={(e) => {
            if (!draft.id) {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                void handleImportFiles(e.dataTransfer.files, 'dialog');
              }
            }
          }}
        />
      </DialogModal>

      {/* Replace unsaved edits confirmation */}
      <ConfirmDialog
        open={Boolean(pendingImport)}
        onOpenChange={(val) => !val && setPendingImport(null)}
        title="Replace unsaved changes?"
        description={`Importing "${pendingImport?.filename ?? 'file'}" will overwrite your current unsaved edits in the Skill dialog.`}
        confirmLabel="Replace draft"
        destructive={false}
        onConfirm={() => {
          if (pendingImport) {
            applyImportedMarkdown(pendingImport.parsed);
            setPendingImport(null);
          }
        }}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={Boolean(deleteConfirmId)}
        onOpenChange={(val) => !val && setDeleteConfirmId(null)}
        title={`Delete skill "${targetDeleteSkill?.name || ''}"?`}
        description="This will permanently delete this skill. Chats will no longer receive its instructions."
        confirmLabel="Delete skill"
        onConfirm={async () => {
          if (deleteConfirmId) {
            await handleDelete(deleteConfirmId);
          }
        }}
      />
    </div>
  );
};
