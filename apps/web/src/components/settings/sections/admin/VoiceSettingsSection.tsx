import React, { useCallback, useEffect, useState } from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { apiFetch } from '../../../../lib/api';
import { useUiStore } from '../../../../stores/uiStore';
import type { AdminDirtyState } from '../../SettingsSearchIndex';
import { Button, Input, Select, Switch } from '../../../ui/Primitives';

interface VoiceAdminState {
  enabled: boolean;
  sttProvider: 'browser' | 'openai' | 'elevenlabs';
  ttsProvider: 'openai' | 'elevenlabs';
  openaiBaseUrl: string | null;
  hasOpenaiKey: boolean;
  openaiTtsModel: string;
  openaiTtsVoice: string;
  openaiSttModel: string;
  hasElevenlabsKey: boolean;
  elevenlabsVoiceId: string | null;
  elevenlabsModelId: string;
  languageHint: string | null;
  allowUserVoiceSelection: boolean;
  maxVoiceMinutesPerPeriod: number;
  storeAudio: boolean;
}

export const VoiceSettingsSection: React.FC<{
  onDirtyStateChange?: (state: AdminDirtyState | null) => void;
}> = ({ onDirtyStateChange }) => {
  const pushToast = useUiStore((s) => s.pushToast);
  const [loaded, setLoaded] = useState<VoiceAdminState | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [sttProvider, setSttProvider] = useState<'browser' | 'openai' | 'elevenlabs'>('browser');
  const [ttsProvider, setTtsProvider] = useState<'openai' | 'elevenlabs'>('openai');
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [openaiTtsModel, setOpenaiTtsModel] = useState('tts-1');
  const [openaiTtsVoice, setOpenaiTtsVoice] = useState('alloy');
  const [openaiSttModel, setOpenaiSttModel] = useState('whisper-1');
  const [elevenlabsApiKey, setElevenlabsApiKey] = useState('');
  const [elevenlabsVoiceId, setElevenlabsVoiceId] = useState('');
  const [elevenlabsModelId, setElevenlabsModelId] = useState('eleven_multilingual_v2');
  const [languageHint, setLanguageHint] = useState('');
  const [allowUserVoiceSelection, setAllowUserVoiceSelection] = useState(true);
  const [maxMinutes, setMaxMinutes] = useState('60');
  const [saving, setSaving] = useState(false);

  const hydrate = useCallback((v: VoiceAdminState) => {
    setLoaded(v);
    setEnabled(v.enabled);
    setSttProvider(v.sttProvider);
    setTtsProvider(v.ttsProvider);
    setOpenaiBaseUrl(v.openaiBaseUrl ?? '');
    setOpenaiApiKey('');
    setOpenaiTtsModel(v.openaiTtsModel ?? 'tts-1');
    setOpenaiTtsVoice(v.openaiTtsVoice ?? 'alloy');
    setOpenaiSttModel(v.openaiSttModel ?? 'whisper-1');
    setElevenlabsApiKey('');
    setElevenlabsVoiceId(v.elevenlabsVoiceId ?? '');
    setElevenlabsModelId(v.elevenlabsModelId ?? 'eleven_multilingual_v2');
    setLanguageHint(v.languageHint ?? '');
    setAllowUserVoiceSelection(v.allowUserVoiceSelection);
    setMaxMinutes(String(v.maxVoiceMinutesPerPeriod));
  }, []);

  const loadVoice = useCallback(async () => {
    try {
      const res = await apiFetch<{ voice: VoiceAdminState }>('/api/admin/voice');
      hydrate(res.voice);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load voice settings', 'error');
    }
  }, [hydrate, pushToast]);

  useEffect(() => {
    void loadVoice();
  }, [loadVoice]);

  const dirty = Boolean(
    loaded &&
      (enabled !== loaded.enabled ||
        sttProvider !== loaded.sttProvider ||
        ttsProvider !== loaded.ttsProvider ||
        openaiBaseUrl !== (loaded.openaiBaseUrl ?? '') ||
        openaiApiKey.length > 0 ||
        openaiTtsModel !== (loaded.openaiTtsModel ?? 'tts-1') ||
        openaiTtsVoice !== (loaded.openaiTtsVoice ?? 'alloy') ||
        openaiSttModel !== (loaded.openaiSttModel ?? 'whisper-1') ||
        elevenlabsApiKey.length > 0 ||
        elevenlabsVoiceId !== (loaded.elevenlabsVoiceId ?? '') ||
        elevenlabsModelId !== (loaded.elevenlabsModelId ?? 'eleven_multilingual_v2') ||
        languageHint !== (loaded.languageHint ?? '') ||
        allowUserVoiceSelection !== loaded.allowUserVoiceSelection ||
        maxMinutes !== String(loaded.maxVoiceMinutesPerPeriod))
  );

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const res = await apiFetch<{ voice: VoiceAdminState }>('/api/admin/voice', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          sttProvider,
          ttsProvider,
          openaiBaseUrl: openaiBaseUrl.trim() || null,
          ...(openaiApiKey.trim() ? { openaiApiKey: openaiApiKey.trim() } : {}),
          openaiTtsModel: openaiTtsModel.trim() || 'tts-1',
          openaiTtsVoice: openaiTtsVoice.trim() || 'alloy',
          openaiSttModel: openaiSttModel.trim() || 'whisper-1',
          ...(elevenlabsApiKey.trim() ? { elevenlabsApiKey: elevenlabsApiKey.trim() } : {}),
          elevenlabsVoiceId: elevenlabsVoiceId.trim() || null,
          elevenlabsModelId: elevenlabsModelId.trim() || 'eleven_multilingual_v2',
          languageHint: languageHint.trim() || null,
          allowUserVoiceSelection,
          maxVoiceMinutesPerPeriod: Math.max(1, Number.parseInt(maxMinutes, 10) || 60),
        }),
      });
      hydrate(res.voice);
      pushToast('Voice settings saved');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save voice settings', 'error');
    } finally {
      setSaving(false);
    }
  }, [
    allowUserVoiceSelection,
    elevenlabsApiKey,
    elevenlabsModelId,
    elevenlabsVoiceId,
    enabled,
    hydrate,
    languageHint,
    maxMinutes,
    openaiApiKey,
    openaiBaseUrl,
    openaiSttModel,
    openaiTtsModel,
    openaiTtsVoice,
    pushToast,
    sttProvider,
    ttsProvider,
  ]);

  const handleReset = useCallback(() => {
    if (loaded) hydrate(loaded);
  }, [hydrate, loaded]);

  useEffect(() => {
    if (!onDirtyStateChange) return;
    if (!dirty) {
      onDirtyStateChange(null);
      return;
    }
    onDirtyStateChange({
      dirty: true,
      saving,
      label: 'Unsaved voice configuration',
      onSave: handleSave,
      onReset: handleReset,
    });
    return () => onDirtyStateChange(null);
  }, [dirty, handleReset, handleSave, onDirtyStateChange, saving]);

  if (!loaded) {
    return (
      <div className="space-y-3" data-setting-row="admin-voice-settings">
        <div className="h-10 w-full rounded-[var(--radius-md)] volq-skeleton" />
        <div className="h-32 w-full rounded-[var(--radius-lg)] volq-skeleton" />
      </div>
    );
  }

  return (
    <div className="space-y-5" data-setting-row="admin-voice-settings">
      <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
            <Mic className="w-4 h-4" />
            Server Voice (STT &amp; TTS)
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Route voice transcription and speech synthesis through OpenAI-compatible or ElevenLabs endpoints protected by the SSRF guard.
          </p>
        </div>
        <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Enable server voice" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
          <label htmlFor="voice-stt-provider" className="block text-xs font-medium text-[var(--text-2)]">
            Speech-to-Text provider
          </label>
          <Select
            id="voice-stt-provider"
            value={sttProvider}
            onChange={(e) => setSttProvider(e.target.value as 'browser' | 'openai' | 'elevenlabs')}
          >
            <option value="browser">Browser Web Speech (fallback)</option>
            <option value="openai">OpenAI-compatible Whisper</option>
            <option value="elevenlabs">ElevenLabs Speech-to-Text</option>
          </Select>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
          <label htmlFor="voice-tts-provider" className="block text-xs font-medium text-[var(--text-2)]">
            Text-to-Speech provider
          </label>
          <Select
            id="voice-tts-provider"
            value={ttsProvider}
            onChange={(e) => setTtsProvider(e.target.value as 'openai' | 'elevenlabs')}
          >
            <option value="openai">OpenAI-compatible Speech</option>
            <option value="elevenlabs">ElevenLabs Voices</option>
          </Select>
        </div>
      </div>

      <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
          <Volume2 className="w-4 h-4" />
          OpenAI-compatible Voice Settings
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="voice-openai-url" className="block text-xs text-[var(--text-muted)] mb-1">
              Base URL (optional, defaults to https://api.openai.com)
            </label>
            <Input
              id="voice-openai-url"
              value={openaiBaseUrl}
              onChange={(e) => setOpenaiBaseUrl(e.target.value)}
              placeholder="https://api.openai.com"
            />
          </div>
          <div>
            <label htmlFor="voice-openai-key" className="block text-xs text-[var(--text-muted)] mb-1">
              API Key {loaded.hasOpenaiKey ? '(encrypted on server)' : '(optional for local)'}
            </label>
            <Input
              id="voice-openai-key"
              type="password"
              value={openaiApiKey}
              onChange={(e) => setOpenaiApiKey(e.target.value)}
              placeholder={loaded.hasOpenaiKey ? 'Leave empty to keep existing key' : 'sk-...'}
            />
          </div>
          <div>
            <label htmlFor="voice-stt-model" className="block text-xs text-[var(--text-muted)] mb-1">
              STT Model
            </label>
            <Input
              id="voice-stt-model"
              value={openaiSttModel}
              onChange={(e) => setOpenaiSttModel(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="voice-tts-model" className="block text-xs text-[var(--text-muted)] mb-1">
              TTS Model &amp; Voice
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Input
                id="voice-tts-model"
                value={openaiTtsModel}
                onChange={(e) => setOpenaiTtsModel(e.target.value)}
                placeholder="tts-1"
              />
              <Input
                value={openaiTtsVoice}
                onChange={(e) => setOpenaiTtsVoice(e.target.value)}
                aria-label="OpenAI TTS Voice"
                placeholder="alloy"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
        <div className="text-xs font-semibold text-[var(--text)]">
          ElevenLabs &amp; Quotas
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="voice-el-key" className="block text-xs text-[var(--text-muted)] mb-1">
              ElevenLabs Key {loaded.hasElevenlabsKey ? '(saved)' : ''}
            </label>
            <Input
              id="voice-el-key"
              type="password"
              value={elevenlabsApiKey}
              onChange={(e) => setElevenlabsApiKey(e.target.value)}
              placeholder={loaded.hasElevenlabsKey ? 'Leave empty to keep key' : 'xi-api-key'}
            />
          </div>
          <div>
            <label htmlFor="voice-el-voice" className="block text-xs text-[var(--text-muted)] mb-1">
              ElevenLabs Voice ID
            </label>
            <Input
              id="voice-el-voice"
              value={elevenlabsVoiceId}
              onChange={(e) => setElevenlabsVoiceId(e.target.value)}
              placeholder="21m00Tcm4TlvDq8ikWAM"
            />
          </div>
          <div>
            <label htmlFor="voice-quota-mins" className="block text-xs text-[var(--text-muted)] mb-1">
              Daily user minutes
            </label>
            <Input
              id="voice-quota-mins"
              type="number"
              min={1}
              max={10000}
              value={maxMinutes}
              onChange={(e) => setMaxMinutes(e.target.value)}
            />
          </div>
        </div>
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-[var(--text-2)]">Allow per-request user voice overrides</span>
          <Switch
            checked={allowUserVoiceSelection}
            onCheckedChange={setAllowUserVoiceSelection}
            aria-label="Allow user voice selection"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        {dirty && (
          <Button variant="secondary" onClick={handleReset} disabled={saving}>
            Reset
          </Button>
        )}
        <Button variant="primary" onClick={() => void handleSave()} disabled={saving}>
          {saving ? 'Saving...' : 'Save Voice Settings'}
        </Button>
      </div>
    </div>
  );
};
