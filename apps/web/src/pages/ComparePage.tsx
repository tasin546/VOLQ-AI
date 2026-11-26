import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Check,
  Columns,
  Copy,
  ImagePlus,
  Loader2,
  Menu,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, readSseStream } from '../lib/api';
import { MAX_IMAGE_BYTES, MAX_IMAGE_MB, MAX_IMAGES_PER_MESSAGE } from '../lib/constants';
import type { Chat, ChatImageAttachment, DiscoveredModel, Message } from '../lib/types';
import { useChatStore } from '../stores/chatStore';
import { useUiStore } from '../stores/uiStore';
import { Badge, Button, IconButton, Select } from '../components/ui/Primitives';

const MarkdownContent = lazy(() => import('../components/chat/MarkdownContent'));

interface CompareTarget {
  connectionId: string;
  modelId: string;
}

interface CompareColumnState {
  target: CompareTarget;
  modelName: string;
  content: string;
  status: 'idle' | 'streaming' | 'done' | 'error';
  error?: string;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
}

export const ComparePage: React.FC = () => {
  const navigate = useNavigate();
  const models = useChatStore((s) => s.models);
  const adoptComparedChat = useChatStore((s) => s.adoptComparedChat);
  const { setMobileDrawerOpen, pushToast } = useUiStore();

  const [selectedTargets, setSelectedTargets] = useState<CompareTarget[]>([]);
  const [columns, setColumns] = useState<CompareColumnState[]>([]);
  const [prompt, setPrompt] = useState('');
  const [submittedPrompt, setSubmittedPrompt] = useState('');
  const [submittedImages, setSubmittedImages] = useState<ChatImageAttachment[]>([]);
  const [images, setImages] = useState<ChatImageAttachment[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [mobileActiveIdx, setMobileActiveIdx] = useState(0);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [adoptingIdx, setAdoptingIdx] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (models.length >= 2 && selectedTargets.length === 0) {
      setSelectedTargets([
        { connectionId: models[0]!.connectionId, modelId: models[0]!.id },
        { connectionId: models[1]!.connectionId, modelId: models[1]!.id },
      ]);
    } else if (models.length === 1 && selectedTargets.length === 0) {
      setSelectedTargets([{ connectionId: models[0]!.connectionId, modelId: models[0]!.id }]);
    }
  }, [models, selectedTargets.length]);

  const modelLookup = useMemo(() => {
    const map = new Map<string, DiscoveredModel>();
    for (const m of models) {
      map.set(`${m.connectionId}:${m.id}`, m);
    }
    return map;
  }, [models]);

  const handleTargetChange = (index: number, combined: string) => {
    const [connectionId, ...rest] = combined.split(':');
    const modelId = rest.join(':');
    if (!connectionId || !modelId) return;
    setSelectedTargets((prev) =>
      prev.map((t, idx) => (idx === index ? { connectionId, modelId } : t))
    );
  };

  const handleAddColumn = () => {
    if (selectedTargets.length >= 4 || models.length === 0) return;
    const used = new Set(selectedTargets.map((t) => `${t.connectionId}:${t.modelId}`));
    const next = models.find((m) => !used.has(`${m.connectionId}:${m.id}`)) ?? models[0]!;
    setSelectedTargets((prev) => [...prev, { connectionId: next.connectionId, modelId: next.id }]);
  };

  const handleRemoveColumn = (idx: number) => {
    if (selectedTargets.length <= 2) return;
    setSelectedTargets((prev) => prev.filter((_, i) => i !== idx));
    setMobileActiveIdx((prev) => Math.max(0, Math.min(prev, selectedTargets.length - 2)));
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = MAX_IMAGES_PER_MESSAGE - images.length;
    if (remaining <= 0) {
      pushToast(`Maximum ${MAX_IMAGES_PER_MESSAGE} images allowed`, 'error');
      return;
    }
    const files = Array.from(fileList).slice(0, remaining);
    const loaded: ChatImageAttachment[] = [];
    for (const f of files) {
      if (f.size > MAX_IMAGE_BYTES) {
        pushToast(`${f.name} exceeds ${MAX_IMAGE_MB} MB limit`, 'error');
        continue;
      }
      const dataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(f);
      });
      if (dataUrl) {
        const comma = dataUrl.indexOf(',');
        loaded.push({
          mimeType: f.type as ChatImageAttachment['mimeType'],
          dataBase64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
        });
      }
    }
    if (loaded.length > 0) {
      setImages((prev) => [...prev, ...loaded].slice(0, MAX_IMAGES_PER_MESSAGE));
    }
  };

  const handleRunCompare = async (overridePrompt?: string) => {
    const trimmed = (overridePrompt ?? prompt).trim();
    if (!trimmed || isRunning) return;
    const distinctKeys = new Set(selectedTargets.map((t) => `${t.connectionId}:${t.modelId}`));
    if (selectedTargets.length < 2 || distinctKeys.size !== selectedTargets.length) {
      pushToast('Select 2 to 4 distinct models to compare', 'error');
      return;
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setIsRunning(true);
    setSubmittedPrompt(trimmed);
    const outgoingImages = images;
    setSubmittedImages(outgoingImages);
    if (!overridePrompt) {
      setPrompt('');
      setImages([]);
    }

    setColumns(
      selectedTargets.map((target) => ({
        target,
        modelName:
          modelLookup.get(`${target.connectionId}:${target.modelId}`)?.name ?? target.modelId,
        content: '',
        status: 'streaming',
      }))
    );
    setMobileActiveIdx(0);

    try {
      await readSseStream(
        '/api/chats/compare/stream',
        {
          prompt: trimmed,
          images: outgoingImages,
          targets: selectedTargets,
        },
        (evt) => {
          const idx = typeof evt.targetIndex === 'number' ? evt.targetIndex : -1;
          if (idx < 0) return;

          if (evt.type === 'start') {
            setColumns((prev) =>
              prev.map((c, i) =>
                i === idx
                  ? {
                      ...c,
                      modelName: String(evt.modelName ?? c.modelName),
                      status: 'streaming',
                    }
                  : c
              )
            );
          } else if (evt.type === 'delta') {
            const delta = String(evt.content ?? '');
            setColumns((prev) =>
              prev.map((c, i) => (i === idx ? { ...c, content: c.content + delta } : c))
            );
          } else if (evt.type === 'done') {
            setColumns((prev) =>
              prev.map((c, i) =>
                i === idx
                  ? {
                      ...c,
                      content: String(evt.content ?? c.content),
                      status: 'done',
                      latencyMs: typeof evt.latencyMs === 'number' ? evt.latencyMs : undefined,
                      inputTokens: typeof evt.inputTokens === 'number' ? evt.inputTokens : undefined,
                      outputTokens:
                        typeof evt.outputTokens === 'number' ? evt.outputTokens : undefined,
                    }
                  : c
              )
            );
          } else if (evt.type === 'error') {
            setColumns((prev) =>
              prev.map((c, i) =>
                i === idx
                  ? {
                      ...c,
                      status: 'error',
                      error: String(evt.error ?? 'Failed to generate response'),
                    }
                  : c
              )
            );
          }
        },
        ctrl.signal
      );
    } catch (err) {
      if (!ctrl.signal.aborted) {
        const msg = err instanceof Error ? err.message : 'Comparison stream failed';
        pushToast(msg, 'error');
        setColumns((prev) =>
          prev.map((c) =>
            c.status === 'streaming' ? { ...c, status: 'error', error: msg } : c
          )
        );
      }
    } finally {
      abortRef.current = null;
      setIsRunning(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsRunning(false);
    setColumns((prev) =>
      prev.map((c) =>
        c.status === 'streaming' ? { ...c, status: 'error', error: 'Stopped by user' } : c
      )
    );
  };

  const handlePickWinner = async (idx: number) => {
    const col = columns[idx];
    if (!col || !col.content.trim() || adoptingIdx !== null) return;
    setAdoptingIdx(idx);
    try {
      const res = await apiFetch<{ chat: Chat; messages: Message[] }>(
        '/api/chats/compare/accept',
        {
          method: 'POST',
          body: JSON.stringify({
            prompt: submittedPrompt,
            images: submittedImages,
            connectionId: col.target.connectionId,
            modelId: col.target.modelId,
            response: col.content,
          }),
        }
      );
      adoptComparedChat(res.chat, res.messages);
      pushToast(`Continued with ${col.modelName}`);
      navigate('/');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to continue chat', 'error');
    } finally {
      setAdoptingIdx(null);
    }
  };

  const gridColsClass =
    selectedTargets.length === 2
      ? 'md:grid-cols-2'
      : selectedTargets.length === 3
        ? 'md:grid-cols-2 lg:grid-cols-3'
        : 'md:grid-cols-2 xl:grid-cols-4';

  return (
    <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
      <header className="shrink-0 min-h-16 px-3 md:px-6 py-2.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface)]/65 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <IconButton
            size="lg"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open navigation sidebar"
            className="md:hidden"
          >
            <Menu className="w-5 h-5" />
          </IconButton>
          <Columns className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <h1 className="text-sm sm:text-base font-semibold text-[var(--text)] truncate">
            Model Compare
          </h1>
          <Badge>{selectedTargets.length} models</Badge>
        </div>

        <div className="flex items-center gap-2">
          {selectedTargets.length < 4 && models.length >= 2 && (
            <Button size="sm" variant="secondary" onClick={handleAddColumn} disabled={isRunning}>
              <Plus className="w-3.5 h-3.5" />
              Add model
            </Button>
          )}
          {columns.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                handleStop();
                setColumns([]);
                setSubmittedPrompt('');
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 space-y-4">
        {/* Model Slot Selectors */}
        <div className={`grid grid-cols-1 ${gridColsClass} gap-2.5`}>
          {selectedTargets.map((target, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2"
            >
              <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                #{idx + 1}
              </span>
              <Select
                aria-label={`Select comparison model ${idx + 1}`}
                value={`${target.connectionId}:${target.modelId}`}
                onChange={(e) => handleTargetChange(idx, e.target.value)}
                disabled={isRunning}
                className="flex-1 min-w-0 h-8 text-xs"
              >
                {models.map((m) => (
                  <option key={`${m.connectionId}:${m.id}`} value={`${m.connectionId}:${m.id}`}>
                    {m.name} ({m.connectionName})
                  </option>
                ))}
              </Select>
              {selectedTargets.length > 2 && (
                <IconButton
                  size="sm"
                  aria-label={`Remove model slot ${idx + 1}`}
                  onClick={() => handleRemoveColumn(idx)}
                  disabled={isRunning}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </IconButton>
              )}
            </div>
          ))}
        </div>

        {columns.length === 0 ? (
          <div className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)]/75 p-8 text-center space-y-2 max-w-xl mx-auto mt-8">
            <Columns className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
            <h2 className="text-base font-semibold text-[var(--text)]">
              Side-by-side response benchmark
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Send one prompt to 2–4 models concurrently, compare latency and quality side by side, and promote the strongest answer into a full chat thread.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {submittedPrompt && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-3 text-sm text-[var(--text)]">
                <span className="text-xs font-medium text-[var(--text-muted)] mr-2">Prompt:</span>
                <span>{submittedPrompt}</span>
              </div>
            )}

            {/* Mobile Tab Bar (< 768px) */}
            <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1">
              {columns.map((col, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setMobileActiveIdx(idx)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium shrink-0 border transition-colors ${
                    mobileActiveIdx === idx
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent'
                      : 'bg-[var(--surface)] text-[var(--text-2)] border-[var(--border)]'
                  }`}
                >
                  {col.modelName}
                </button>
              ))}
            </div>

            {/* Parallel Columns Grid */}
            <div className={`grid grid-cols-1 ${gridColsClass} gap-3`}>
              {columns.map((col, idx) => (
                <section
                  key={`${col.target.connectionId}:${col.target.modelId}:${idx}`}
                  className={`${
                    mobileActiveIdx === idx ? 'flex' : 'hidden md:flex'
                  } flex-col rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] min-h-[280px] overflow-hidden`}
                >
                  <div className="px-3.5 py-2.5 border-b border-[var(--border)] bg-[var(--surface-raised)] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text)] truncate">
                        {col.modelName}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {col.status === 'streaming'
                          ? 'Streaming...'
                          : col.latencyMs
                            ? `${(col.latencyMs / 1000).toFixed(2)}s${
                                col.outputTokens ? ` · ${col.outputTokens} tok` : ''
                              }`
                            : col.status === 'error'
                              ? 'Failed'
                              : 'Ready'}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {col.content && (
                        <IconButton
                          size="sm"
                          aria-label={`Copy ${col.modelName} response`}
                          onClick={async () => {
                            await navigator.clipboard.writeText(col.content);
                            setCopiedIdx(idx);
                            setTimeout(() => setCopiedIdx(null), 1400);
                          }}
                        >
                          {copiedIdx === idx ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </IconButton>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 p-3.5 overflow-y-auto text-sm">
                    {col.status === 'error' ? (
                      <div className="rounded-[var(--radius-md)] border border-[var(--status-error)]/40 bg-[var(--status-error-soft)] p-3 text-xs text-[var(--status-error)] space-y-2">
                        <div>{col.error}</div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleRunCompare(submittedPrompt)}
                        >
                          <RotateCcw className="w-3 h-3" />
                          Retry compare
                        </Button>
                      </div>
                    ) : !col.content && col.status === 'streaming' ? (
                      <div className="space-y-2">
                        <div className="h-3.5 w-3/4 rounded volq-skeleton" />
                        <div className="h-3.5 w-full rounded volq-skeleton" />
                        <div className="h-3.5 w-2/3 rounded volq-skeleton" />
                      </div>
                    ) : (
                      <Suspense fallback={<div className="h-12 rounded volq-skeleton" />}>
                        <MarkdownContent content={col.content} />
                      </Suspense>
                    )}
                  </div>

                  {col.content && col.status !== 'streaming' && (
                    <div className="px-3.5 py-2.5 border-t border-[var(--border)] bg-[var(--surface-raised)]/60">
                      <Button
                        size="sm"
                        variant="primary"
                        className="w-full"
                        disabled={adoptingIdx !== null}
                        onClick={() => void handlePickWinner(idx)}
                      >
                        {adoptingIdx === idx ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5" />
                        )}
                        Pick winner &amp; continue
                      </Button>
                    </div>
                  )}
                </section>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Shared Compare Composer */}
      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--bg)] px-3 sm:px-5 py-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleFilesSelected(e.target.files);
            e.target.value = '';
          }}
        />
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2 max-w-[900px] mx-auto mb-2">
            {images.map((img, i) => (
              <div key={i} className="relative">
                <img
                  src={`data:${img.mimeType};base64,${img.dataBase64}`}
                  alt={`Compare attachment ${i + 1}`}
                  className="w-11 h-11 rounded-[var(--radius-sm)] object-cover border border-[var(--border)]"
                />
                <button
                  type="button"
                  aria-label={`Remove compare image ${i + 1}`}
                  onClick={() => setImages((prev) => prev.filter((_, k) => k !== i))}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[var(--surface-raised)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--text)]"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="max-w-[900px] mx-auto volq-composer-glass px-3 py-2 flex items-end gap-2">
          <IconButton
            aria-label="Attach image to compare"
            onClick={() => fileInputRef.current?.click()}
            disabled={isRunning}
          >
            <ImagePlus className="w-4 h-4" />
          </IconButton>
          <textarea
            rows={1}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleRunCompare();
              }
            }}
            placeholder={
              models.length < 2
                ? 'Configure at least 2 models to compare...'
                : 'Enter a prompt to compare selected models...'
            }
            aria-label="Comparison prompt"
            className="flex-1 min-w-0 min-h-[22px] bg-transparent text-[15px] text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none resize-none leading-[22px] max-h-32 py-1"
          />
          {isRunning ? (
            <button
              type="button"
              onClick={handleStop}
              aria-label="Stop comparison"
              className="w-9 h-9 rounded-full bg-[var(--status-error-soft)] text-[var(--status-error)] border border-[var(--status-error)]/40 flex items-center justify-center shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleRunCompare()}
              disabled={!prompt.trim() || models.length < 2}
              aria-label="Compare models"
              className="w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shrink-0 disabled:opacity-45"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
