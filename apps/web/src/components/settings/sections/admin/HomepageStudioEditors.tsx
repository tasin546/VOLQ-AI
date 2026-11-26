import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BUILTIN_ROUTE_OPTIONS,
  FEATURE_ICON_MAP,
  FEATURE_ICON_NAMES,
  type HomepageButtonActionType,
  type HomepageButtonVariant,
  type HomepageFeatureCard,
  type HomepageFooterLink,
  type HomepageNavItem,
  type HomepageStarterChip,
  sanitizeHomepageUrl,
} from '../../../../lib/homepageConfig';
import { Button, Input, Select, Switch, Textarea } from '../../../ui/Primitives';

/** Move an element one position up (-1) or down (+1) without mutating the source array. */
export function moveListItem<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const nextIdx = index + delta;
  if (nextIdx < 0 || nextIdx >= items.length) return items;
  const copy = items.slice();
  const [moved] = copy.splice(index, 1);
  if (moved !== undefined) {
    copy.splice(nextIdx, 0, moved);
  }
  return copy;
}

export const AssetUploadRow: React.FC<{
  label: string;
  helper: string;
  currentUrl: string | null;
  uploading: boolean;
  onUploadFile: (file: File) => void;
  onClearUrl: () => void;
}> = ({ label, helper, currentUrl, uploading, onUploadFile, onClearUrl }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-3">
      <div className="flex items-center gap-3 min-w-0">
        {currentUrl ? (
          <img
            src={currentUrl}
            alt={label}
            className="w-10 h-10 rounded-[var(--radius-md)] border border-[var(--border)] object-cover shrink-0 bg-[var(--bg)]"
          />
        ) : (
          <div className="w-10 h-10 rounded-[var(--radius-md)] border border-dashed border-[var(--border)] flex items-center justify-center text-[10px] text-[var(--text-subtle)] shrink-0">
            None
          </div>
        )}
        <div className="min-w-0">
          <div className="text-xs font-medium text-[var(--text)]">{label}</div>
          <div className="text-[11px] text-[var(--text-muted)] truncate">{helper}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <input
          ref={inputRef}
          type="file"
          accept=".png,.webp,.jpg,.jpeg,.svg,image/png,image/webp,image/jpeg,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) onUploadFile(file);
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="w-3.5 h-3.5" />
          {uploading ? 'Uploading...' : 'Upload'}
        </Button>
        {currentUrl && (
          <Button type="button" size="sm" variant="ghost" onClick={onClearUrl}>
            Clear
          </Button>
        )}
      </div>
    </div>
  );
};

export const NavButtonListEditor: React.FC<{
  title: string;
  description: string;
  items: HomepageNavItem[];
  maxItems?: number;
  defaultActionType?: HomepageButtonActionType;
  defaultVariant?: HomepageButtonVariant;
  onChange: (next: HomepageNavItem[]) => void;
}> = ({
  title,
  description,
  items,
  maxItems = 6,
  defaultActionType = 'route',
  defaultVariant = 'secondary',
  onChange,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(items[0]?.id ?? null);

  const updateItem = (id: string, patch: Partial<HomepageNavItem>) => {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const addItem = () => {
    if (items.length >= maxItems) return;
    const id = `btn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextItem: HomepageNavItem = {
      id,
      label: 'Custom Action',
      actionType: defaultActionType,
      target: defaultActionType === 'prompt' ? 'Help me get started' : '/docs',
      variant: defaultVariant,
      hidden: false,
      openInNewTab: false,
      isBuiltin: false,
    };
    onChange([...items, nextItem]);
    setExpandedId(id);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-[var(--text)]">{title}</h4>
          <p className="text-[11px] text-[var(--text-muted)]">{description}</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={items.length >= maxItems}
          onClick={addItem}
        >
          <Plus className="w-3.5 h-3.5" />
          Add ({items.length}/{maxItems})
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border)] p-3 text-xs text-[var(--text-muted)]">
          No items configured. Add a custom button or keep empty.
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item, idx) => {
            const isExpanded = expandedId === item.id;
            const urlInvalid =
              item.actionType !== 'prompt' &&
              (!sanitizeHomepageUrl(item.target) ||
                (item.actionType === 'route' && !item.target.trim().startsWith('/')) ||
                (item.actionType === 'url' &&
                  !item.target.trim().startsWith('https://') &&
                  !item.target.trim().startsWith('http://')));

            return (
              <div
                key={item.id}
                className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    className="flex items-center gap-2 text-left min-w-0 flex-1"
                  >
                    <span
                      className={`text-xs font-medium truncate ${
                        item.hidden ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'
                      }`}
                    >
                      {item.label || 'Untitled Button'}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] uppercase shrink-0">
                      {item.variant}
                    </span>
                    {urlInvalid && (
                      <span className="text-[10px] text-[var(--status-error)] font-medium shrink-0">
                        Invalid target
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={item.hidden ? `Show ${item.label}` : `Hide ${item.label}`}
                      title={item.hidden ? 'Hidden — click to show' : 'Visible — click to hide'}
                      onClick={() => updateItem(item.id, { hidden: !item.hidden })}
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]"
                    >
                      {item.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${item.label} up`}
                      disabled={idx === 0}
                      onClick={() => onChange(moveListItem(items, idx, -1))}
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${item.label} down`}
                      disabled={idx === items.length - 1}
                      onClick={() => onChange(moveListItem(items, idx, 1))}
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {!item.isBuiltin && (
                      <button
                        type="button"
                        aria-label={`Delete ${item.label}`}
                        onClick={() => onChange(items.filter((x) => x.id !== item.id))}
                        className="p-1.5 rounded-[var(--radius-sm)] text-[var(--status-error)] hover:bg-[var(--status-error-soft)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border)]">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">Label</label>
                      <Input
                        value={item.label}
                        maxLength={60}
                        onChange={(e) => updateItem(item.id, { label: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">Style Variant</label>
                      <Select
                        value={item.variant}
                        onChange={(e) =>
                          updateItem(item.id, { variant: e.target.value as HomepageButtonVariant })
                        }
                      >
                        <option value="primary">Primary</option>
                        <option value="secondary">Secondary / Outline</option>
                        <option value="ghost">Ghost / Subtle</option>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">Action Type</label>
                      <Select
                        value={item.actionType}
                        onChange={(e) => {
                          const nextType = e.target.value as HomepageButtonActionType;
                          updateItem(item.id, {
                            actionType: nextType,
                            target:
                              nextType === 'route'
                                ? '/docs'
                                : nextType === 'url'
                                  ? 'https://example.com'
                                  : 'Help me get started',
                            openInNewTab: nextType === 'url',
                          });
                        }}
                      >
                        <option value="route">Built-in App Route</option>
                        <option value="url">External https:// URL</option>
                        <option value="prompt">Pre-fill Chat Prompt</option>
                      </Select>
                    </div>

                    {item.actionType === 'route' ? (
                      <div className="space-y-1">
                        <label className="text-[11px] text-[var(--text-muted)]">Route Target</label>
                        <Select
                          value={
                            BUILTIN_ROUTE_OPTIONS.some((r) => r.value === item.target)
                              ? item.target
                              : ''
                          }
                          onChange={(e) => {
                            if (e.target.value) updateItem(item.id, { target: e.target.value });
                          }}
                        >
                          {BUILTIN_ROUTE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                          {!BUILTIN_ROUTE_OPTIONS.some((r) => r.value === item.target) && (
                            <option value="">Custom ({item.target})</option>
                          )}
                        </Select>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <label className="text-[11px] text-[var(--text-muted)]">
                          {item.actionType === 'url' ? 'External URL' : 'Prompt Text'}
                        </label>
                        <Input
                          value={item.target}
                          onChange={(e) => updateItem(item.id, { target: e.target.value })}
                          placeholder={
                            item.actionType === 'url'
                              ? 'https://docs.example.com'
                              : 'Summarize our quarterly metrics...'
                          }
                          aria-invalid={urlInvalid}
                          className={urlInvalid ? 'border-[var(--status-error)]' : ''}
                        />
                      </div>
                    )}

                    {urlInvalid && (
                      <p className="sm:col-span-2 text-[11px] text-[var(--status-error)]">
                        {item.actionType === 'route'
                          ? 'Built-in route must start with a single /.'
                          : 'External URL must begin with https:// or http:// (no javascript: or data: links).'}
                      </p>
                    )}

                    <div className="sm:col-span-2 flex items-center justify-between pt-1">
                      <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <Switch
                          checked={item.openInNewTab}
                          onCheckedChange={(checked) => updateItem(item.id, { openInNewTab: checked })}
                        />
                        Open in new browser tab
                      </label>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const FeatureCardsEditor: React.FC<{
  cards: HomepageFeatureCard[];
  onChange: (next: HomepageFeatureCard[]) => void;
}> = ({ cards, onChange }) => {
  const [expandedId, setExpandedId] = useState<string | null>(cards[0]?.id ?? null);

  const addCard = () => {
    if (cards.length >= 12) return;
    const id = `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChange([
      ...cards,
      {
        id,
        icon: 'Sparkles',
        title: 'Custom Capability',
        description: 'Describe a capability or workflow for your team.',
        hidden: false,
      },
    ]);
    setExpandedId(id);
  };

  const updateCard = (id: string, patch: Partial<HomepageFeatureCard>) => {
    onChange(cards.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-[var(--text)]">Feature Cards</h4>
          <p className="text-[11px] text-[var(--text-muted)]">
            Customize title, copy, Lucide icon, visibility, and card order.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={cards.length >= 12}
          onClick={addCard}
        >
          <Plus className="w-3.5 h-3.5" />
          Add Card ({cards.length}/12)
        </Button>
      </div>

      <div className="space-y-2">
        {cards.map((card, idx) => {
          const IconComp = FEATURE_ICON_MAP[card.icon] ?? FEATURE_ICON_MAP.Sparkles!;
          const isExpanded = expandedId === card.id;
          return (
            <div
              key={card.id}
              className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : card.id)}
                  className="flex items-center gap-2 text-left min-w-0 flex-1"
                >
                  <IconComp className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span
                    className={`text-xs font-medium truncate ${
                      card.hidden ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'
                    }`}
                  >
                    {card.title || 'Untitled Card'}
                  </span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={card.hidden ? `Show ${card.title}` : `Hide ${card.title}`}
                    onClick={() => updateCard(card.id, { hidden: !card.hidden })}
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]"
                  >
                    {card.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${card.title} up`}
                    disabled={idx === 0}
                    onClick={() => onChange(moveListItem(cards, idx, -1))}
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${card.title} down`}
                    disabled={idx === cards.length - 1}
                    onClick={() => onChange(moveListItem(cards, idx, 1))}
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${card.title}`}
                    onClick={() => onChange(cards.filter((c) => c.id !== card.id))}
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--status-error)] hover:bg-[var(--status-error-soft)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">Title</label>
                      <Input
                        value={card.title}
                        maxLength={90}
                        onChange={(e) => updateCard(card.id, { title: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">Lucide Icon</label>
                      <Select
                        value={card.icon}
                        onChange={(e) => updateCard(card.id, { icon: e.target.value })}
                      >
                        {FEATURE_ICON_NAMES.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[var(--text-muted)]">Description</label>
                    <Textarea
                      rows={2}
                      maxLength={400}
                      value={card.description}
                      onChange={(e) => updateCard(card.id, { description: e.target.value })}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const StarterChipsEditor: React.FC<{
  chips: HomepageStarterChip[];
  onChange: (next: HomepageStarterChip[]) => void;
}> = ({ chips, onChange }) => {
  const addChip = () => {
    if (chips.length >= 8) return;
    onChange([
      ...chips,
      {
        id: `chip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: 'New Prompt',
        prompt: 'Explain how to configure local models cleanly.',
        hidden: false,
      },
    ]);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text)]">Quick-Start Prompt Chips</span>
        <Button type="button" size="sm" variant="secondary" disabled={chips.length >= 8} onClick={addChip}>
          <Plus className="w-3.5 h-3.5" />
          Add Chip ({chips.length}/8)
        </Button>
      </div>

      {chips.map((chip, idx) => (
        <div
          key={chip.id}
          className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-3 space-y-2"
        >
          <div className="flex items-center gap-2">
            <Input
              value={chip.label}
              maxLength={60}
              placeholder="Chip button label"
              onChange={(e) =>
                onChange(chips.map((c) => (c.id === chip.id ? { ...c, label: e.target.value } : c)))
              }
            />
            <button
              type="button"
              aria-label={chip.hidden ? `Show ${chip.label}` : `Hide ${chip.label}`}
              onClick={() =>
                onChange(chips.map((c) => (c.id === chip.id ? { ...c, hidden: !c.hidden } : c)))
              }
              className="p-2 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] shrink-0"
            >
              {chip.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              aria-label={`Move ${chip.label} up`}
              disabled={idx === 0}
              onClick={() => onChange(moveListItem(chips, idx, -1))}
              className="p-2 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-30 shrink-0"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Delete ${chip.label}`}
              onClick={() => onChange(chips.filter((c) => c.id !== chip.id))}
              className="p-2 rounded-[var(--radius-sm)] text-[var(--status-error)] hover:bg-[var(--status-error-soft)] shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <Input
            value={chip.prompt}
            maxLength={500}
            placeholder="Pre-filled workspace prompt"
            onChange={(e) =>
              onChange(chips.map((c) => (c.id === chip.id ? { ...c, prompt: e.target.value } : c)))
            }
          />
        </div>
      ))}
    </div>
  );
};

export const FooterLinksEditor: React.FC<{
  links: HomepageFooterLink[];
  onChange: (next: HomepageFooterLink[]) => void;
}> = ({ links, onChange }) => {
  const addLink = () => {
    if (links.length >= 12) return;
    onChange([
      ...links,
      {
        id: `flink-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: 'Privacy Policy',
        href: 'https://example.com/privacy',
        openInNewTab: true,
        hidden: false,
      },
    ]);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text)]">Footer &amp; External Links</span>
        <Button type="button" size="sm" variant="secondary" disabled={links.length >= 12} onClick={addLink}>
          <Plus className="w-3.5 h-3.5" />
          Add Link ({links.length}/12)
        </Button>
      </div>

      {links.map((link, idx) => {
        const hrefInvalid = !sanitizeHomepageUrl(link.href);
        return (
          <div
            key={link.id}
            className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-3 space-y-2"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Input
                value={link.label}
                maxLength={60}
                placeholder="Link label"
                onChange={(e) =>
                  onChange(
                    links.map((l) => (l.id === link.id ? { ...l, label: e.target.value } : l))
                  )
                }
              />
              <Input
                value={link.href}
                maxLength={1024}
                placeholder="/docs or https://..."
                aria-invalid={hrefInvalid}
                className={hrefInvalid ? 'border-[var(--status-error)]' : ''}
                onChange={(e) =>
                  onChange(
                    links.map((l) => (l.id === link.id ? { ...l, href: e.target.value } : l))
                  )
                }
              />
            </div>
            {hrefInvalid && (
              <p className="text-[11px] text-[var(--status-error)]">
                URL must be a relative route (/...) or valid http(s):// address.
              </p>
            )}
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <Switch
                  checked={link.openInNewTab}
                  onCheckedChange={(checked) =>
                    onChange(
                      links.map((l) => (l.id === link.id ? { ...l, openInNewTab: checked } : l))
                    )
                  }
                />
                Open in new tab
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={link.hidden ? `Show ${link.label}` : `Hide ${link.label}`}
                  onClick={() =>
                    onChange(links.map((l) => (l.id === link.id ? { ...l, hidden: !l.hidden } : l)))
                  }
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  {link.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  aria-label={`Move ${link.label} up`}
                  disabled={idx === 0}
                  onClick={() => onChange(moveListItem(links, idx, -1))}
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${link.label}`}
                  onClick={() => onChange(links.filter((l) => l.id !== link.id))}
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--status-error)] hover:bg-[var(--status-error-soft)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
