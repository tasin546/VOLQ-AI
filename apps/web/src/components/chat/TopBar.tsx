import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  Eraser,
  FileJson,
  HardDrive,
  Link2,
  Menu,
  MoreVertical,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatModKey } from '../../lib/shortcuts';
import { resolveModelDisplayName } from '../../lib/modelResolver';
import { useChatStore } from '../../stores/chatStore';
import { useUiStore } from '../../stores/uiStore';
import {
  AppDropdown,
  AppTooltip,
  Badge,
  Button,
  ConfirmDialog,
  DialogModal,
  DropdownContent,
  DropdownItem,
  IconButton,
  Input,
} from '../ui/Primitives';

export const TopBar: React.FC = () => {
  const { setModelPickerOpen, setMobileDrawerOpen, pushToast } = useUiStore();
  const { activeChat, messages, models, selectedModel, clearActiveChat, requestDeleteChat } =
    useChatStore();
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [hasActiveShare, setHasActiveShare] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const currentModelInfo = models.find(
    (m) => m.connectionId === selectedModel?.connectionId && m.id === selectedModel?.modelId
  );

  const displayLabel = selectedModel
    ? resolveModelDisplayName(models, selectedModel.connectionId, selectedModel.modelId)
    : models.length === 0
      ? 'Select model'
      : 'Select model';
  const fullModelTooltip = currentModelInfo
    ? `${currentModelInfo.name}${
        currentModelInfo.name !== currentModelInfo.id ? ` (${currentModelInfo.id})` : ''
      } · ${currentModelInfo.connectionName}`
    : selectedModel?.modelId ?? 'Choose a model';

  const handleExport = async (format: 'md' | 'json') => {
    if (!activeChat) return;
    try {
      const res = await fetch(`/api/chats/${activeChat.id}/export?format=${format}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        pushToast(`Export failed (${res.status})`, 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeChat.title.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 48) || 'chat'}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.warn('[topbar] Export failed:', err);
      pushToast('Export failed. Please try again.', 'error');
    }
  };

  const handleShareMarkdown = async () => {
    if (!activeChat || messages.length === 0) return;
    const md = [
      `# ${activeChat.title}`,
      '',
      ...messages.map(
        (m) =>
          `## ${
            m.role === 'user'
              ? 'User'
              : `Assistant (${resolveModelDisplayName(models, m.connectionId, m.modelId)})`
          }\n\n${m.content}`
      ),
    ].join('\n\n');
    try {
      await navigator.clipboard.writeText(md);
      pushToast('Copied conversation as Markdown');
    } catch {
      pushToast('Clipboard access failed', 'error');
    }
  };

  const handleOpenShare = async () => {
    if (!activeChat) return;
    setShareOpen(true);
    setShareUrl(null);
    setShareCopied(false);
    setShareBusy(true);
    try {
      const existing = await apiFetch<{ share: { id: string; createdAt: string } | null }>(
        `/api/chats/${activeChat.id}/share`
      );
      setHasActiveShare(Boolean(existing.share));
    } catch {
      setHasActiveShare(false);
    } finally {
      setShareBusy(false);
    }
  };

  const handleCreateShareLink = async () => {
    if (!activeChat) return;
    setShareBusy(true);
    try {
      const res = await apiFetch<{ share: { url: string } }>(
        `/api/chats/${activeChat.id}/share`,
        { method: 'POST' }
      );
      const fullUrl = `${window.location.origin}${res.share.url}`;
      setShareUrl(fullUrl);
      setHasActiveShare(true);
      try {
        await navigator.clipboard.writeText(fullUrl);
        setShareCopied(true);
      } catch {
        // clipboard optional
      }
      pushToast('Share link created');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create share link', 'error');
    } finally {
      setShareBusy(false);
    }
  };

  const handleRevokeShareLink = async () => {
    if (!activeChat) return;
    setShareBusy(true);
    try {
      await apiFetch(`/api/chats/${activeChat.id}/share`, { method: 'DELETE' });
      setShareUrl(null);
      setHasActiveShare(false);
      pushToast('Share link revoked');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to revoke share link', 'error');
    } finally {
      setShareBusy(false);
    }
  };

  const handleConfirmClear = async () => {
    if (!activeChat) return;
    setClearing(true);
    try {
      await clearActiveChat();
      setConfirmClearOpen(false);
      pushToast('Conversation cleared');
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <header className="relative z-20 shrink-0 h-16 px-3 md:px-6 flex items-center justify-between gap-2 bg-gradient-to-b from-[var(--bg)] via-[var(--bg)]/85 to-transparent">
        <div className="flex items-center gap-2 min-w-0">
          <IconButton
            size="lg"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open navigation sidebar"
            className="md:hidden"
          >
            <Menu className="w-5 h-5" strokeWidth={1.7} />
          </IconButton>

          <AppTooltip content={fullModelTooltip} side="bottom">
            <button
              type="button"
              onClick={() => setModelPickerOpen(true)}
              aria-label="Select model"
              className="inline-flex items-center gap-2 max-w-[62vw] sm:max-w-[380px] h-10 px-3.5 rounded-full hover:bg-[var(--surface-hover)] border border-transparent hover:border-[var(--border)] transition-colors min-w-0"
            >
              {currentModelInfo ? (
                currentModelInfo.isLocal ? (
                  <HardDrive className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                )
              ) : null}
              <span className="text-sm font-medium truncate text-[var(--text)]">
                {displayLabel}
              </span>
              {currentModelInfo && (
                <Badge className="hidden sm:inline-flex shrink-0">
                  {currentModelInfo.isLocal ? 'Local' : 'Hosted'}
                </Badge>
              )}
              <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono rounded-[var(--radius-sm)] bg-[var(--surface-hover)] text-[var(--text-subtle)] shrink-0">
                {formatModKey('k')}
              </kbd>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-subtle)] shrink-0" />
            </button>
          </AppTooltip>
        </div>

        <AppDropdown.Root>
          <AppDropdown.Trigger asChild>
            <IconButton
              aria-label="Conversation options"
              disabled={!activeChat}
              className="w-10 h-10"
            >
              <MoreVertical className="w-4 h-4" strokeWidth={1.7} />
            </IconButton>
          </AppDropdown.Trigger>

          {activeChat && (
            <DropdownContent align="end" className="min-w-[196px]">
              <DropdownItem onSelect={() => void handleOpenShare()}>
                <Link2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                Create share link
              </DropdownItem>
              <DropdownItem onSelect={() => void handleShareMarkdown()}>
                <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                Share as Markdown
              </DropdownItem>
              <DropdownItem onSelect={() => handleExport('md')}>
                <Download className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                Export Markdown
              </DropdownItem>
              <DropdownItem onSelect={() => handleExport('json')}>
                <FileJson className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                Export JSON
              </DropdownItem>
              <div className="border-t border-[var(--border)] my-1" />
              <DropdownItem destructive onSelect={() => setConfirmClearOpen(true)}>
                <Eraser className="w-3.5 h-3.5" />
                Clear messages
              </DropdownItem>
              <DropdownItem destructive onSelect={() => requestDeleteChat(activeChat)}>
                <Trash2 className="w-3.5 h-3.5" />
                Delete chat
              </DropdownItem>
            </DropdownContent>
          )}
        </AppDropdown.Root>
      </header>

      <ConfirmDialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title="Clear conversation"
        description={`Remove all messages in "${activeChat?.title ?? 'this chat'}"? The conversation entry will remain until deleted.`}
        confirmLabel="Clear messages"
        loading={clearing}
        onConfirm={handleConfirmClear}
      />

      <DialogModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        title="Share read-only snapshot"
        description="Anyone with this link can read a snapshot of the current messages without accessing your account or other chats."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 pt-2">
          {shareUrl ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Input readOnly value={shareUrl} aria-label="Share URL" className="text-xs font-mono" />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await navigator.clipboard.writeText(shareUrl);
                    setShareCopied(true);
                    pushToast('Copied share URL');
                  }}
                >
                  {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </Button>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Creating a new link replaces any earlier share link for this chat.
              </p>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              {hasActiveShare
                ? 'An active share link already exists for this chat. Generate a new link to rotate it, or revoke access immediately.'
                : 'No active share link yet for this conversation.'}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {hasActiveShare && (
              <Button
                variant="secondary"
                disabled={shareBusy}
                onClick={() => void handleRevokeShareLink()}
                className="text-[var(--status-error)]"
              >
                Revoke link
              </Button>
            )}
            <Button
              variant="primary"
              disabled={shareBusy}
              onClick={() => void handleCreateShareLink()}
            >
              {shareUrl || hasActiveShare ? 'Generate new link' : 'Create link'}
            </Button>
          </div>
        </div>
      </DialogModal>
    </>
  );
};
