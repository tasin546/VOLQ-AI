import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ArrowLeft, Bot, Copy, Check, Lock, User as UserIcon } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { Button } from '../components/ui/Primitives';
import { ObsidianBackdrop } from '../components/ui/ObsidianBackdrop';
import { BrandMark } from '../components/brand/BrandMark';

const MarkdownContent = lazy(() => import('../components/chat/MarkdownContent'));

interface SharedMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images: Array<{ mimeType: string; dataBase64: string }>;
  modelId: string | null;
  createdAt: string;
}

interface SharedChatPayload {
  id: string;
  title: string;
  createdAt: string;
  messages: SharedMessageItem[];
}

export const SharePage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [share, setShare] = useState<SharedChatPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError('Invalid share link');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    void apiFetch<{ share: SharedChatPayload }>(`/api/shares/${encodeURIComponent(token)}`)
      .then((res) => {
        if (!active) return;
        setShare(res.share);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Shared conversation not found or revoked');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleCopyMessage = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch (err) {
      console.warn('[share] Clipboard copy failed:', err);
    }
  };

  return (
    <div className="relative min-h-dvh w-full bg-[var(--bg)] text-[var(--text)] flex flex-col">
      <ObsidianBackdrop />

      <header className="relative z-10 shrink-0 h-16 px-4 sm:px-6 border-b border-[var(--border)] bg-[var(--surface)]/85 backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark size={26} showName />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-2)] shrink-0">
            <Lock className="w-3 h-3" />
            Read-only snapshot
          </span>
        </div>

        <Link to="/">
          <Button size="sm" variant="secondary">
            <ArrowLeft className="w-3.5 h-3.5" />
            Open workspace
          </Button>
        </Link>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-[780px] mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <div className="space-y-4">
            <div className="h-7 w-64 rounded volq-skeleton" />
            <div className="h-24 w-full rounded-[var(--radius-lg)] volq-skeleton" />
            <div className="h-40 w-full rounded-[var(--radius-lg)] volq-skeleton" />
          </div>
        ) : error || !share ? (
          <div className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
            <h1 className="text-lg font-semibold text-[var(--text)]">Link unavailable</h1>
            <p className="text-sm text-[var(--text-muted)]">
              {error ?? 'This shared conversation could not be found or has been revoked.'}
            </p>
            <div className="pt-2">
              <Link to="/">
                <Button variant="primary">Go to VOLQ AI</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-1 border-b border-[var(--border)] pb-4">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text)] break-words">
                {share.title}
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Shared snapshot · {new Date(share.createdAt).toLocaleString()}
              </p>
            </div>

            <div className="space-y-6">
              {share.messages.map((msg) => (
                <article key={msg.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-2)]">
                      {msg.role === 'user' ? (
                        <>
                          <UserIcon className="w-3.5 h-3.5" />
                          <span>User</span>
                        </>
                      ) : (
                        <>
                          <Bot className="w-3.5 h-3.5" />
                          <span>{msg.modelId || 'Assistant'}</span>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyMessage(msg.id, msg.content)}
                      aria-label="Copy message"
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] px-2 py-1 rounded-[var(--radius-sm)] hover:bg-[var(--surface-hover)]"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3 h-3" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  {msg.images.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {msg.images.map((img, i) => (
                        <img
                          key={i}
                          src={`data:${img.mimeType};base64,${img.dataBase64}`}
                          alt={`Shared attachment ${i + 1}`}
                          className="max-h-56 rounded-[var(--radius-md)] border border-[var(--border)] object-contain"
                        />
                      ))}
                    </div>
                  )}

                  {msg.role === 'user' ? (
                    <div className="rounded-[var(--radius-lg)] bg-[var(--surface-raised)] border border-[var(--border)] px-4 py-3 text-sm whitespace-pre-wrap break-words">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="prose prose-sm max-w-none text-[var(--text)]">
                      <Suspense fallback={<div className="h-12 w-full rounded volq-skeleton" />}>
                        <MarkdownContent content={msg.content} />
                      </Suspense>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
