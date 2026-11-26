import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Monitor,
  RotateCcw,
  Save,
  Smartphone,
  Upload,
} from 'lucide-react';
import { apiFetch, ApiError, getCsrfToken } from '../../../../lib/api';
import {
  cloneDefaultHomepageConfig,
  type HomepageConfig,
  type HomepageHeroBgMode,
  type HomepageLogoMode,
  sanitizeHomepageUrl,
} from '../../../../lib/homepageConfig';
import { LandingPage } from '../../../../pages/LandingPage';
import { useUiStore } from '../../../../stores/uiStore';
import { Button, ConfirmDialog, Input, Select, Switch, Textarea } from '../../../ui/Primitives';
import type { AdminDirtyState } from '../../SettingsSearchIndex';
import {
  AssetUploadRow,
  FeatureCardsEditor,
  FooterLinksEditor,
  NavButtonListEditor,
  StarterChipsEditor,
} from './HomepageStudioEditors';

type StudioTab = 'brand' | 'hero' | 'buttons' | 'sections';
type PreviewTheme = 'obsidian' | 'amoled' | 'frost';

function collectConfigValidationErrors(cfg: HomepageConfig): string[] {
  const errors: string[] = [];
  if (!cfg.brand.appName.trim()) errors.push('Application Name is required.');
  if (!cfg.brand.tagline.trim()) errors.push('Tagline is required.');
  if (!cfg.hero.headline.trim()) errors.push('Hero Headline is required.');

  if (cfg.brand.logoMode === 'url' && (!cfg.brand.logoUrl || !sanitizeHomepageUrl(cfg.brand.logoUrl))) {
    errors.push('Brand Logo URL must be a valid https:// URL or relative path.');
  }
  if (cfg.brand.faviconUrl && !sanitizeHomepageUrl(cfg.brand.faviconUrl)) {
    errors.push('Favicon URL must be a valid https:// URL or relative path.');
  }
  if (cfg.hero.badge.href && !sanitizeHomepageUrl(cfg.hero.badge.href)) {
    errors.push('Hero Badge link URL is invalid.');
  }
  if (
    cfg.hero.backgroundMode === 'url' &&
    (!cfg.hero.backgroundImageUrl || !sanitizeHomepageUrl(cfg.hero.backgroundImageUrl))
  ) {
    errors.push('Hero Background URL must be a valid https:// URL or relative path.');
  }
  if (!sanitizeHomepageUrl(cfg.sections.setupTeaserCtaHref || '/docs')) {
    errors.push('Setup Teaser CTA target URL is invalid.');
  }

  for (const item of [...cfg.header.links, ...cfg.hero.ctaButtons]) {
    if (!item.label.trim()) errors.push('All buttons/links must have a label.');
    if (item.actionType === 'route' && (!sanitizeHomepageUrl(item.target) || !item.target.trim().startsWith('/'))) {
      errors.push(`Button "${item.label || item.id}" requires an internal route starting with /.`);
    }
    if (
      item.actionType === 'url' &&
      (!sanitizeHomepageUrl(item.target) ||
        (!item.target.trim().startsWith('https://') && !item.target.trim().startsWith('http://')))
    ) {
      errors.push(`Button "${item.label || item.id}" requires an http(s):// URL.`);
    }
  }

  for (const link of cfg.footer.links) {
    if (!link.label.trim()) errors.push('All footer links require a label.');
    if (!sanitizeHomepageUrl(link.href)) {
      errors.push(`Footer link "${link.label || link.id}" has an invalid URL.`);
    }
  }

  return errors;
}

export const HomepageStudioSection: React.FC<{
  onDirtyStateChange?: (state: AdminDirtyState | null) => void;
}> = ({ onDirtyStateChange }) => {
  const { homepageConfig, setHomepageConfig, pushToast } = useUiStore();

  const [savedConfig, setSavedConfig] = useState<HomepageConfig>(homepageConfig);
  const [draft, setDraft] = useState<HomepageConfig>(homepageConfig);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<'logo' | 'favicon' | 'heroBg' | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>('brand');
  const [showPreview, setShowPreview] = useState(true);
  const [previewTheme, setPreviewTheme] = useState<PreviewTheme>('obsidian');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [serverError, setServerError] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void apiFetch<{ config: HomepageConfig }>('/api/admin/homepage-config')
      .then((res) => {
        if (!active) return;
        setSavedConfig(res.config);
        setDraft(res.config);
        setHomepageConfig(res.config);
      })
      .catch((err) => {
        if (!active) return;
        setServerError(err instanceof Error ? err.message : 'Failed to load studio configuration');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setHomepageConfig]);

  const validationErrors = useMemo(() => collectConfigValidationErrors(draft), [draft]);
  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedConfig),
    [draft, savedConfig]
  );

  const handlePublish = useCallback(async () => {
    if (validationErrors.length > 0) {
      pushToast(validationErrors[0]!, 'error');
      return;
    }
    setSaving(true);
    setServerError(null);
    try {
      const res = await apiFetch<{ config: HomepageConfig }>('/api/admin/homepage-config', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      setSavedConfig(res.config);
      setDraft(res.config);
      setHomepageConfig(res.config);
      pushToast('Homepage configuration published');
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error ? err.message : 'Failed to publish changes';
      setServerError(msg);
      pushToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }, [draft, validationErrors, setHomepageConfig, pushToast]);

  const handleDiscard = useCallback(() => {
    setDraft(savedConfig);
    setServerError(null);
  }, [savedConfig]);

  useEffect(() => {
    if (!onDirtyStateChange) return;
    if (!isDirty) {
      onDirtyStateChange(null);
      return;
    }
    onDirtyStateChange({
      dirty: true,
      saving,
      label: 'Unpublished homepage studio changes',
      onSave: handlePublish,
      onReset: handleDiscard,
    });
  }, [isDirty, saving, handlePublish, handleDiscard, onDirtyStateChange]);

  useEffect(() => {
    return () => onDirtyStateChange?.(null);
  }, [onDirtyStateChange]);

  const uploadAsset = async (kind: 'logo' | 'favicon' | 'heroBg', file: File) => {
    if (file.size > 512 * 1024) {
      pushToast('File exceeds 512 KB maximum limit.', 'error');
      return;
    }
    setUploadingKind(kind);
    setServerError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const headers: HeadersInit = {};
      const csrf = getCsrfToken();
      if (csrf) headers['x-csrf-token'] = csrf;

      const response = await fetch(`/api/admin/homepage-config/assets/${kind}`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: formData,
      });
      const payload = (await response.json()) as {
        config?: HomepageConfig;
        error?: string;
      };
      if (!response.ok || !payload.config) {
        throw new Error(payload.error || 'Asset upload failed');
      }

      const uploadedConfig = payload.config;
      // Preserve unsaved draft edits while updating just the uploaded asset field
      setDraft((prev) => ({
        ...prev,
        brand: {
          ...prev.brand,
          assetVersion: uploadedConfig.brand.assetVersion,
          ...(kind === 'logo'
            ? { logoMode: 'upload', logoUrl: uploadedConfig.brand.logoUrl }
            : {}),
          ...(kind === 'favicon' ? { faviconUrl: uploadedConfig.brand.faviconUrl } : {}),
        },
        hero: {
          ...prev.hero,
          ...(kind === 'heroBg'
            ? {
                backgroundMode: 'upload',
                backgroundImageUrl: uploadedConfig.hero.backgroundImageUrl,
              }
            : {}),
        },
      }));
      setSavedConfig(uploadedConfig);
      setHomepageConfig(uploadedConfig);
      pushToast('Uploaded image (<= 512 KB)');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Asset upload failed';
      setServerError(msg);
      pushToast(msg, 'error');
    } finally {
      setUploadingKind(null);
    }
  };

  const handleResetToDefaults = async () => {
    setSaving(true);
    setServerError(null);
    try {
      const res = await apiFetch<{ config: HomepageConfig }>('/api/admin/homepage-config/reset', {
        method: 'POST',
      });
      setSavedConfig(res.config);
      setDraft(res.config);
      setHomepageConfig(res.config);
      setConfirmResetOpen(false);
      pushToast('Homepage restored to VOLQ AI defaults');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reset defaults';
      setServerError(msg);
      pushToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `volq-homepage-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<HomepageConfig>;
      if (!parsed || parsed.version !== 1 || !parsed.brand || !parsed.hero || !parsed.footer) {
        throw new Error('JSON file is missing required HomepageConfig v1 fields.');
      }
      const base = cloneDefaultHomepageConfig();
      const merged: HomepageConfig = {
        version: 1,
        brand: { ...base.brand, ...parsed.brand },
        header: { ...base.header, ...parsed.header },
        hero: {
          ...base.hero,
          ...parsed.hero,
          badge: { ...base.hero.badge, ...(parsed.hero.badge ?? {}) },
        },
        sections: { ...base.sections, ...(parsed.sections ?? {}) },
        footer: { ...base.footer, ...parsed.footer },
      };
      const errs = collectConfigValidationErrors(merged);
      if (errs.length > 0) {
        throw new Error(errs[0]!);
      }
      setDraft(merged);
      setServerError(null);
      pushToast('Imported config into draft — click Publish Changes to go live.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON config file';
      setServerError(msg);
      pushToast(msg, 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-10 rounded-[var(--radius-md)] volq-skeleton" />
        <div className="h-44 rounded-[var(--radius-lg)] volq-skeleton" />
      </div>
    );
  }

  return (
    <div id="homepage-studio-brand" className="space-y-5">
      {/* Studio Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={saving || validationErrors.length > 0}
            onClick={() => void handlePublish()}
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Publishing...' : 'Publish Changes'}
          </Button>
          {isDirty && (
            <Button type="button" size="sm" variant="ghost" onClick={handleDiscard}>
              Discard
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setShowPreview((p) => !p)}
          >
            {showPreview ? 'Hide Preview' : 'Show Live Preview'}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleImportJson(f);
            }}
          />
          <Button type="button" size="sm" variant="ghost" onClick={handleExportJson}>
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => importInputRef.current?.click()}
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => setConfirmResetOpen(true)}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </Button>
        </div>
      </div>

      {(serverError || validationErrors.length > 0) && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--status-error)]/40 bg-[var(--status-error-soft)] px-3.5 py-2.5 text-xs text-[var(--status-error)] space-y-1"
        >
          {serverError && <p>{serverError}</p>}
          {validationErrors.map((err) => (
            <p key={err}>{err}</p>
          ))}
        </div>
      )}

      <div className={`grid gap-5 ${showPreview ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'}`}>
        {/* Editor Column */}
        <div className={`${showPreview ? 'xl:col-span-6' : ''} space-y-4 min-w-0`}>
          {/* Category Tabs */}
          <div
            role="tablist"
            aria-label="Homepage customization sections"
            className="flex flex-wrap gap-1.5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)] p-1"
          >
            {(
              [
                { id: 'brand', label: 'Brand & Footer' },
                { id: 'hero', label: 'Hero & Prompts' },
                { id: 'buttons', label: 'Buttons & Nav' },
                { id: 'sections', label: 'Sections & Cards' },
              ] as Array<{ id: StudioTab; label: string }>
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 min-w-[110px] px-3 py-1.5 rounded-[var(--radius-md)] text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--surface-active)] text-[var(--text)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'brand' && (
            <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Global White-Label Identity
                </h3>
                <div className="space-y-1">
                  <label htmlFor="hs-app-name" className="text-xs font-medium text-[var(--text)]">
                    Application Name
                  </label>
                  <Input
                    id="hs-app-name"
                    maxLength={60}
                    value={draft.brand.appName}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        brand: { ...prev.brand, appName: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="hs-tagline" className="text-xs font-medium text-[var(--text)]">
                    Title Tagline
                  </label>
                  <Input
                    id="hs-tagline"
                    maxLength={140}
                    value={draft.brand.tagline}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        brand: { ...prev.brand, tagline: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="hs-meta-desc" className="text-xs font-medium text-[var(--text)]">
                    Meta Description (SEO)
                  </label>
                  <Textarea
                    id="hs-meta-desc"
                    rows={2}
                    maxLength={320}
                    value={draft.brand.metaDescription}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        brand: { ...prev.brand, metaDescription: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-[var(--border)]">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Logo &amp; Favicon (max 512 KB PNG/SVG/WEBP or URL)
                </h3>
                <div className="space-y-1">
                  <label htmlFor="hs-logo-mode" className="text-xs font-medium text-[var(--text)]">
                    Logo Display Mode
                  </label>
                  <Select
                    id="hs-logo-mode"
                    value={draft.brand.logoMode}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        brand: { ...prev.brand, logoMode: e.target.value as HomepageLogoMode },
                      }))
                    }
                  >
                    <option value="default">Default Emblem + App Name</option>
                    <option value="upload">Uploaded Brand Logo</option>
                    <option value="url">External https:// Logo URL</option>
                    <option value="text-only">Text-Only Brand Name</option>
                    <option value="hidden">Hide Logo Completely</option>
                  </Select>
                </div>

                {draft.brand.logoMode === 'url' && (
                  <div className="space-y-1">
                    <label htmlFor="hs-logo-url" className="text-xs font-medium text-[var(--text)]">
                      Brand Logo URL
                    </label>
                    <Input
                      id="hs-logo-url"
                      value={draft.brand.logoUrl ?? ''}
                      placeholder="https://example.com/logo.png"
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          brand: { ...prev.brand, logoUrl: e.target.value || null },
                        }))
                      }
                    />
                  </div>
                )}

                <AssetUploadRow
                  label="Custom Brand Logo"
                  helper="PNG, SVG, WEBP, JPG (max 512 KB)"
                  currentUrl={draft.brand.logoUrl}
                  uploading={uploadingKind === 'logo'}
                  onUploadFile={(file) => void uploadAsset('logo', file)}
                  onClearUrl={() =>
                    setDraft((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, logoMode: 'default', logoUrl: null },
                    }))
                  }
                />

                <div className="space-y-1">
                  <label htmlFor="hs-favicon-url" className="text-xs font-medium text-[var(--text)]">
                    Favicon URL (optional)
                  </label>
                  <Input
                    id="hs-favicon-url"
                    value={draft.brand.faviconUrl ?? ''}
                    placeholder="/api/public/homepage-assets/favicon or https://..."
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        brand: { ...prev.brand, faviconUrl: e.target.value || null },
                      }))
                    }
                  />
                </div>

                <AssetUploadRow
                  label="Custom Favicon"
                  helper="PNG, SVG, WEBP (max 512 KB)"
                  currentUrl={draft.brand.faviconUrl}
                  uploading={uploadingKind === 'favicon'}
                  onUploadFile={(file) => void uploadAsset('favicon', file)}
                  onClearUrl={() =>
                    setDraft((prev) => ({
                      ...prev,
                      brand: { ...prev.brand, faviconUrl: null },
                    }))
                  }
                />
              </div>

              <div className="space-y-3 pt-3 border-t border-[var(--border)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Footer &amp; Links
                  </span>
                  <label className="flex items-center gap-2 text-xs text-[var(--text)]">
                    <Switch
                      checked={draft.footer.visible}
                      onCheckedChange={(checked) =>
                        setDraft((prev) => ({
                          ...prev,
                          footer: { ...prev.footer, visible: checked },
                        }))
                      }
                    />
                    Show Footer
                  </label>
                </div>

                <div className="space-y-1">
                  <label htmlFor="hs-copyright" className="text-xs font-medium text-[var(--text)]">
                    Copyright / Footer Description
                  </label>
                  <Input
                    id="hs-copyright"
                    maxLength={240}
                    value={draft.footer.copyrightText}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, copyrightText: e.target.value },
                      }))
                    }
                  />
                </div>

                <label className="flex items-center justify-between text-xs text-[var(--text)]">
                  <span>Show &quot;Powered by VOLQ AI&quot; when white-labeled</span>
                  <Switch
                    checked={draft.footer.showPoweredBy}
                    onCheckedChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, showPoweredBy: checked },
                      }))
                    }
                  />
                </label>

                <FooterLinksEditor
                  links={draft.footer.links}
                  onChange={(links) =>
                    setDraft((prev) => ({ ...prev, footer: { ...prev.footer, links } }))
                  }
                />
              </div>
            </div>
          )}

          {activeTab === 'hero' && (
            <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Hero Section Controls
                </h3>
                <label className="flex items-center gap-2 text-xs text-[var(--text)]">
                  <Switch
                    checked={draft.hero.visible}
                    onCheckedChange={(checked) =>
                      setDraft((prev) => ({ ...prev, hero: { ...prev.hero, visible: checked } }))
                    }
                  />
                  Show Hero
                </label>
              </div>

              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text)]">Top Announcement Pill</span>
                  <Switch
                    checked={draft.hero.badge.visible}
                    onCheckedChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        hero: { ...prev.hero, badge: { ...prev.hero.badge, visible: checked } },
                      }))
                    }
                  />
                </div>
                <Input
                  maxLength={100}
                  value={draft.hero.badge.text}
                  placeholder="Open-source · Self-hosted · MIT License"
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      hero: {
                        ...prev.hero,
                        badge: { ...prev.hero.badge, text: e.target.value },
                      },
                    }))
                  }
                />
                <Input
                  maxLength={1024}
                  value={draft.hero.badge.href ?? ''}
                  placeholder="Optional pill link (/docs or https://...)"
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      hero: {
                        ...prev.hero,
                        badge: { ...prev.hero.badge, href: e.target.value || null },
                      },
                    }))
                  }
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="hs-headline" className="text-xs font-medium text-[var(--text)]">
                  Main Headline (&lt;h1&gt;)
                </label>
                <Input
                  id="hs-headline"
                  maxLength={160}
                  value={draft.hero.headline}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      hero: { ...prev.hero, headline: e.target.value },
                    }))
                  }
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="hs-hero-desc" className="text-xs font-medium text-[var(--text)]">
                  Lead Description
                </label>
                <Textarea
                  id="hs-hero-desc"
                  rows={3}
                  maxLength={500}
                  value={draft.hero.description}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      hero: { ...prev.hero, description: e.target.value },
                    }))
                  }
                />
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
                <label htmlFor="hs-bg-mode" className="text-xs font-medium text-[var(--text)]">
                  Hero Background Mode
                </label>
                <Select
                  id="hs-bg-mode"
                  value={draft.hero.backgroundMode}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      hero: {
                        ...prev.hero,
                        backgroundMode: e.target.value as HomepageHeroBgMode,
                      },
                    }))
                  }
                >
                  <option value="default">Default Mountain Atmospheric Backdrop</option>
                  <option value="upload">Uploaded Custom Image (dimmed blend)</option>
                  <option value="url">External https:// Image URL (dimmed blend)</option>
                  <option value="surface">Theme Surface Gradient Only</option>
                  <option value="hidden">Flat Theme Background</option>
                </Select>

                {draft.hero.backgroundMode === 'url' && (
                  <Input
                    value={draft.hero.backgroundImageUrl ?? ''}
                    placeholder="https://example.com/hero.jpg"
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        hero: {
                          ...prev.hero,
                          backgroundImageUrl: e.target.value || null,
                        },
                      }))
                    }
                  />
                )}

                <AssetUploadRow
                  label="Custom Hero Visual"
                  helper="PNG, WEBP, JPG, SVG (max 512 KB)"
                  currentUrl={draft.hero.backgroundImageUrl}
                  uploading={uploadingKind === 'heroBg'}
                  onUploadFile={(file) => void uploadAsset('heroBg', file)}
                  onClearUrl={() =>
                    setDraft((prev) => ({
                      ...prev,
                      hero: {
                        ...prev.hero,
                        backgroundMode: 'default',
                        backgroundImageUrl: null,
                      },
                    }))
                  }
                />
              </div>

              <div className="space-y-3 pt-3 border-t border-[var(--border)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text)]">
                    Show Quick-Start Prompt Bar
                  </span>
                  <Switch
                    checked={draft.hero.starterPromptsVisible}
                    onCheckedChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        hero: { ...prev.hero, starterPromptsVisible: checked },
                      }))
                    }
                  />
                </div>
                <StarterChipsEditor
                  chips={draft.hero.starterPrompts}
                  onChange={(starterPrompts) =>
                    setDraft((prev) => ({ ...prev, hero: { ...prev.hero, starterPrompts } }))
                  }
                />
              </div>
            </div>
          )}

          {activeTab === 'buttons' && (
            <div className="space-y-5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text)]">Show Top Header Bar</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Toggle header visibility or customize every nav link below.
                  </p>
                </div>
                <Switch
                  checked={draft.header.visible}
                  onCheckedChange={(checked) =>
                    setDraft((prev) => ({ ...prev, header: { ...prev.header, visible: checked } }))
                  }
                />
              </div>

              <NavButtonListEditor
                title="Header Navigation Links"
                description="Rename, reorder, style (primary/secondary/ghost), or hide any header link."
                items={draft.header.links}
                maxItems={6}
                defaultVariant="ghost"
                onChange={(links) =>
                  setDraft((prev) => ({ ...prev, header: { ...prev.header, links } }))
                }
              />

              <div className="pt-4 border-t border-[var(--border)]">
                <NavButtonListEditor
                  title="Hero CTA Buttons"
                  description="Control every hero action button, route, prompt prefill, or hide them all."
                  items={draft.hero.ctaButtons}
                  maxItems={6}
                  defaultVariant="primary"
                  onChange={(ctaButtons) =>
                    setDraft((prev) => ({ ...prev, hero: { ...prev.hero, ctaButtons } }))
                  }
                />
              </div>
            </div>
          )}

          {activeTab === 'sections' && (
            <div className="space-y-5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Feature Highlights Section
                </h3>
                <label className="flex items-center gap-2 text-xs text-[var(--text)]">
                  <Switch
                    checked={draft.sections.featuresVisible}
                    onCheckedChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        sections: { ...prev.sections, featuresVisible: checked },
                      }))
                    }
                  />
                  Show Features Section
                </label>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label htmlFor="hs-feat-heading" className="text-xs font-medium text-[var(--text)]">
                    Section Heading
                  </label>
                  <Input
                    id="hs-feat-heading"
                    maxLength={140}
                    value={draft.sections.featuresHeading}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        sections: { ...prev.sections, featuresHeading: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="hs-feat-sub" className="text-xs font-medium text-[var(--text)]">
                    Section Subheading
                  </label>
                  <Textarea
                    id="hs-feat-sub"
                    rows={2}
                    maxLength={280}
                    value={draft.sections.featuresSubheading}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        sections: { ...prev.sections, featuresSubheading: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>

              <FeatureCardsEditor
                cards={draft.sections.featureCards}
                onChange={(featureCards) =>
                  setDraft((prev) => ({
                    ...prev,
                    sections: { ...prev.sections, featureCards },
                  }))
                }
              />

              <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--text)]">
                      Quick Setup / Docs Teaser Banner
                    </h4>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Optional callout banner above the footer.
                    </p>
                  </div>
                  <Switch
                    checked={draft.sections.setupTeaserVisible}
                    onCheckedChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        sections: { ...prev.sections, setupTeaserVisible: checked },
                      }))
                    }
                  />
                </div>
                <Input
                  maxLength={120}
                  value={draft.sections.setupTeaserTitle}
                  placeholder="Teaser heading"
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, setupTeaserTitle: e.target.value },
                    }))
                  }
                />
                <Textarea
                  rows={2}
                  maxLength={320}
                  value={draft.sections.setupTeaserBody}
                  placeholder="Teaser description"
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, setupTeaserBody: e.target.value },
                    }))
                  }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    maxLength={60}
                    value={draft.sections.setupTeaserCtaLabel}
                    placeholder="Button label"
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        sections: { ...prev.sections, setupTeaserCtaLabel: e.target.value },
                      }))
                    }
                  />
                  <Input
                    maxLength={1024}
                    value={draft.sections.setupTeaserCtaHref}
                    placeholder="/docs or https://..."
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        sections: { ...prev.sections, setupTeaserCtaHref: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Preview Column */}
        {showPreview && (
          <div className="xl:col-span-6 space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text)]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                Live Draft Preview
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['obsidian', 'amoled', 'frost'] as PreviewTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPreviewTheme(t)}
                    className={`px-2 py-1 rounded text-[11px] font-medium capitalize transition-colors ${
                      previewTheme === t
                        ? 'bg-[var(--surface-active)] text-[var(--text)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {t === 'amoled' ? 'AMOLED' : t}
                  </button>
                ))}

                <div className="h-4 w-px bg-[var(--border)] mx-1" aria-hidden="true" />

                <button
                  type="button"
                  aria-label="Desktop preview"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`p-1.5 rounded ${
                    previewDevice === 'desktop'
                      ? 'bg-[var(--surface-active)] text-[var(--text)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Mobile 375px preview"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`p-1.5 rounded ${
                    previewDevice === 'mobile'
                      ? 'bg-[var(--surface-active)] text-[var(--text)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)] p-3 overflow-x-auto">
              <div
                data-theme={previewTheme}
                className={`mx-auto rounded-[var(--radius-md)] border border-[var(--border)] overflow-y-auto overflow-x-hidden max-h-[580px] shadow-md bg-[var(--bg)] text-[var(--text)] ${
                  previewDevice === 'mobile' ? 'w-[375px]' : 'w-full'
                }`}
              >
                <LandingPage
                  configOverride={draft}
                  previewMode
                  previewMobile={previewDevice === 'mobile'}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Reset Homepage & Branding to defaults?"
        description="This will restore the original VOLQ AI homepage copy, buttons, cards, and footer links, and delete uploaded homepage logo, favicon, and background images."
        confirmLabel="Reset to Defaults"
        loading={saving}
        onConfirm={handleResetToDefaults}
      />
    </div>
  );
};
