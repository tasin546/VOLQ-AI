import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import {
  type DatabaseSchema,
  DEFAULT_SSRF_POLICY,
  DEFAULT_VOICE_SETTINGS,
  getSetting,
  setSetting,
  type SsrfPolicy,
  type VoiceSettings,
} from '../db/index.js';
import { encryptSecret, tryDecryptSecret } from '../lib/crypto.js';
import { ssrfSafeFetch, validateConnectionUrl } from '../lib/ssrf.js';
import { makeAuthMiddleware } from '../middleware/auth.js';

const updateVoiceSchema = z.object({
  enabled: z.boolean(),
  sttProvider: z.enum(['browser', 'openai', 'elevenlabs']),
  ttsProvider: z.enum(['openai', 'elevenlabs']),
  openaiBaseUrl: z.string().trim().max(500).nullable().optional(),
  openaiApiKey: z.string().trim().max(500).optional(),
  clearOpenaiKey: z.boolean().optional(),
  openaiTtsModel: z.string().trim().min(1).max(120).optional(),
  openaiTtsVoice: z.string().trim().min(1).max(120).optional(),
  openaiSttModel: z.string().trim().min(1).max(120).optional(),
  elevenlabsApiKey: z.string().trim().max(500).optional(),
  clearElevenlabsKey: z.boolean().optional(),
  elevenlabsVoiceId: z.string().trim().max(120).nullable().optional(),
  elevenlabsModelId: z.string().trim().max(120).nullable().optional(),
  languageHint: z.string().trim().max(24).nullable().optional(),
  allowUserVoiceSelection: z.boolean().optional(),
  maxVoiceMinutesPerPeriod: z.number().int().min(1).max(10_000).optional(),
  storeAudio: z.boolean().optional(),
});

const synthesizeSchema = z.object({
  text: z.string().trim().min(1).max(4096),
  voice: z.string().trim().max(120).optional(),
});

const ALLOWED_AUDIO_MIME_PREFIXES = [
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/wav',
  'audio/x-wav',
  'audio/flac',
];

function startOfUtcDayIso(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return d.toISOString();
}

function normalizeVoiceBaseUrl(rawUrl: string | null | undefined, defaultUrl: string): string {
  const base = rawUrl?.trim() || defaultUrl;
  return base.replace(/\/+$/, '').replace(/\/v1$/i, '');
}

async function getVoiceUsedSecondsToday(
  db: Kysely<DatabaseSchema>,
  userId: string,
  nowFn: () => Date
): Promise<number> {
  const sinceIso = startOfUtcDayIso(nowFn());
  const row = await db
    .selectFrom('voice_usage')
    .select(db.fn.sum<number | string>('duration_seconds').as('total'))
    .where('user_id', '=', userId)
    .where('created_at', '>=', sinceIso)
    .executeTakeFirst();
  return Number(row?.total ?? 0);
}

export function registerVoiceRoutes(
  app: FastifyInstance,
  db: Kysely<DatabaseSchema>,
  config: AppConfig,
  nowFn: () => Date = () => new Date()
): void {
  const { authenticate, requireAdmin, verifyCsrf } = makeAuthMiddleware(db, config);

  app.get(
    '/api/admin/voice',
    { preHandler: [authenticate, requireAdmin] },
    async () => {
      const settings = await getSetting<VoiceSettings>(db, 'voice_settings', DEFAULT_VOICE_SETTINGS);
      return {
        voice: {
          enabled: settings.enabled,
          sttProvider: settings.sttProvider,
          ttsProvider: settings.ttsProvider,
          openaiBaseUrl: settings.openaiBaseUrl,
          hasOpenaiKey: Boolean(settings.openaiKeyEncrypted),
          openaiTtsModel: settings.openaiTtsModel ?? 'tts-1',
          openaiTtsVoice: settings.openaiTtsVoice ?? 'alloy',
          openaiSttModel: settings.openaiSttModel ?? 'whisper-1',
          hasElevenlabsKey: Boolean(settings.elevenlabsKeyEncrypted),
          elevenlabsVoiceId: settings.elevenlabsVoiceId,
          elevenlabsModelId: settings.elevenlabsModelId ?? 'eleven_multilingual_v2',
          languageHint: settings.languageHint,
          allowUserVoiceSelection: settings.allowUserVoiceSelection,
          maxVoiceMinutesPerPeriod: settings.maxVoiceMinutesPerPeriod,
          storeAudio: settings.storeAudio,
        },
      };
    }
  );

  app.put(
    '/api/admin/voice',
    { preHandler: [authenticate, requireAdmin, verifyCsrf] },
    async (req) => {
      const body = updateVoiceSchema.parse(req.body);
      const [existing, ssrfPolicy] = await Promise.all([
        getSetting<VoiceSettings>(db, 'voice_settings', DEFAULT_VOICE_SETTINGS),
        getSetting<SsrfPolicy>(db, 'ssrf_policy', DEFAULT_SSRF_POLICY),
      ]);

      const cleanedBaseUrl = body.openaiBaseUrl?.trim() ? body.openaiBaseUrl.trim() : null;
      if (cleanedBaseUrl) {
        await validateConnectionUrl(cleanedBaseUrl, ssrfPolicy);
      }

      let openaiKeyEncrypted = existing.openaiKeyEncrypted;
      if (body.clearOpenaiKey) {
        openaiKeyEncrypted = null;
      } else if (body.openaiApiKey && body.openaiApiKey.length > 0) {
        openaiKeyEncrypted = encryptSecret(body.openaiApiKey, config.encryptionKey);
      }

      let elevenlabsKeyEncrypted = existing.elevenlabsKeyEncrypted;
      if (body.clearElevenlabsKey) {
        elevenlabsKeyEncrypted = null;
      } else if (body.elevenlabsApiKey && body.elevenlabsApiKey.length > 0) {
        elevenlabsKeyEncrypted = encryptSecret(body.elevenlabsApiKey, config.encryptionKey);
      }

      const next: VoiceSettings = {
        enabled: body.enabled,
        sttProvider: body.sttProvider,
        ttsProvider: body.ttsProvider,
        openaiBaseUrl: cleanedBaseUrl,
        openaiKeyEncrypted,
        openaiTtsModel: body.openaiTtsModel ?? existing.openaiTtsModel ?? 'tts-1',
        openaiTtsVoice: body.openaiTtsVoice ?? existing.openaiTtsVoice ?? 'alloy',
        openaiSttModel: body.openaiSttModel ?? existing.openaiSttModel ?? 'whisper-1',
        elevenlabsKeyEncrypted,
        elevenlabsVoiceId:
          body.elevenlabsVoiceId !== undefined
            ? body.elevenlabsVoiceId?.trim() || null
            : existing.elevenlabsVoiceId,
        elevenlabsModelId:
          body.elevenlabsModelId !== undefined
            ? body.elevenlabsModelId?.trim() || null
            : existing.elevenlabsModelId,
        languageHint:
          body.languageHint !== undefined ? body.languageHint?.trim() || null : existing.languageHint,
        allowUserVoiceSelection:
          body.allowUserVoiceSelection ?? existing.allowUserVoiceSelection,
        maxVoiceMinutesPerPeriod:
          body.maxVoiceMinutesPerPeriod ?? existing.maxVoiceMinutesPerPeriod,
        storeAudio: body.storeAudio ?? existing.storeAudio,
      };

      await setSetting(db, 'voice_settings', next);

      return {
        voice: {
          enabled: next.enabled,
          sttProvider: next.sttProvider,
          ttsProvider: next.ttsProvider,
          openaiBaseUrl: next.openaiBaseUrl,
          hasOpenaiKey: Boolean(next.openaiKeyEncrypted),
          openaiTtsModel: next.openaiTtsModel,
          openaiTtsVoice: next.openaiTtsVoice,
          openaiSttModel: next.openaiSttModel,
          hasElevenlabsKey: Boolean(next.elevenlabsKeyEncrypted),
          elevenlabsVoiceId: next.elevenlabsVoiceId,
          elevenlabsModelId: next.elevenlabsModelId,
          languageHint: next.languageHint,
          allowUserVoiceSelection: next.allowUserVoiceSelection,
          maxVoiceMinutesPerPeriod: next.maxVoiceMinutesPerPeriod,
          storeAudio: next.storeAudio,
        },
      };
    }
  );

  app.get('/api/voice/config', { preHandler: [authenticate] }, async (req) => {
    const [settings, usedSeconds] = await Promise.all([
      getSetting<VoiceSettings>(db, 'voice_settings', DEFAULT_VOICE_SETTINGS),
      getVoiceUsedSecondsToday(db, req.auth!.user.id, nowFn),
    ]);

    return {
      enabled: settings.enabled,
      sttProvider: settings.sttProvider,
      ttsProvider: settings.ttsProvider,
      allowUserVoiceSelection: settings.allowUserVoiceSelection,
      openaiTtsVoice: settings.openaiTtsVoice ?? 'alloy',
      maxVoiceMinutesPerPeriod: settings.maxVoiceMinutesPerPeriod,
      usedSeconds,
      remainingSeconds: Math.max(0, settings.maxVoiceMinutesPerPeriod * 60 - usedSeconds),
    };
  });

  app.post(
    '/api/voice/transcribe',
    { preHandler: [authenticate, verifyCsrf] },
    async (req, reply) => {
      const [settings, ssrfPolicy, usedSeconds] = await Promise.all([
        getSetting<VoiceSettings>(db, 'voice_settings', DEFAULT_VOICE_SETTINGS),
        getSetting<SsrfPolicy>(db, 'ssrf_policy', DEFAULT_SSRF_POLICY),
        getVoiceUsedSecondsToday(db, req.auth!.user.id, nowFn),
      ]);

      if (!settings.enabled || settings.sttProvider === 'browser') {
        return reply.code(400).send({ error: 'Server speech-to-text is not enabled' });
      }
      if (usedSeconds >= settings.maxVoiceMinutesPerPeriod * 60) {
        return reply.code(429).send({ error: 'Daily voice quota exceeded' });
      }

      const file = await req.file();
      if (!file) {
        return reply.code(400).send({ error: 'Audio file is required' });
      }
      const mimeLower = file.mimetype.toLowerCase();
      if (!ALLOWED_AUDIO_MIME_PREFIXES.some((p) => mimeLower.startsWith(p))) {
        return reply.code(400).send({ error: `Unsupported audio format: ${file.mimetype}` });
      }

      const audioBuffer = await file.toBuffer();
      if (audioBuffer.length === 0) {
        return reply.code(400).send({ error: 'Uploaded audio file is empty' });
      }

      const estSeconds = Math.max(2, Math.min(600, Math.round(audioBuffer.length / 8000)));
      const nowIso = nowFn().toISOString();

      if (settings.sttProvider === 'openai') {
        const base = normalizeVoiceBaseUrl(settings.openaiBaseUrl, 'https://api.openai.com');
        const targetUrl = `${base}/v1/audio/transcriptions`;
        await validateConnectionUrl(targetUrl, ssrfPolicy);

        const decrypted = tryDecryptSecret(settings.openaiKeyEncrypted, config.encryptionKey);
        if (!decrypted.ok) {
          return reply.code(500).send({ error: 'Configured OpenAI voice key could not be decrypted' });
        }

        const form = new FormData();
        form.append(
          'file',
          new Blob([new Uint8Array(audioBuffer)], { type: file.mimetype }),
          file.filename || 'audio.webm'
        );
        form.append('model', settings.openaiSttModel || 'whisper-1');
        if (settings.languageHint) {
          form.append('language', settings.languageHint);
        }

        const upstream = await ssrfSafeFetch(targetUrl, ssrfPolicy, {
          method: 'POST',
          headers: decrypted.value ? { Authorization: `Bearer ${decrypted.value}` } : {},
          body: form,
        });
        if (!upstream.ok) {
          return reply.code(502).send({ error: `STT upstream error (HTTP ${upstream.status})` });
        }
        const json = (await upstream.json()) as { text?: string };
        await db
          .insertInto('voice_usage')
          .values({
            id: crypto.randomUUID(),
            user_id: req.auth!.user.id,
            kind: 'stt',
            duration_seconds: estSeconds,
            created_at: nowIso,
          })
          .execute();
        return { text: json.text ?? '', durationSeconds: estSeconds };
      }

      // ElevenLabs Speech-to-Text
      const targetUrl = 'https://api.elevenlabs.io/v1/speech-to-text';
      await validateConnectionUrl(targetUrl, ssrfPolicy);
      const decrypted = tryDecryptSecret(settings.elevenlabsKeyEncrypted, config.encryptionKey);
      if (!decrypted.ok || !decrypted.value) {
        return reply.code(400).send({ error: 'ElevenLabs API key is not configured' });
      }
      const form = new FormData();
      form.append(
        'file',
        new Blob([new Uint8Array(audioBuffer)], { type: file.mimetype }),
        file.filename || 'audio.webm'
      );
      form.append('model_id', settings.elevenlabsModelId || 'scribe_v1');

      const upstream = await ssrfSafeFetch(targetUrl, ssrfPolicy, {
        method: 'POST',
        headers: { 'xi-api-key': decrypted.value },
        body: form,
      });
      if (!upstream.ok) {
        return reply.code(502).send({ error: `ElevenLabs STT error (HTTP ${upstream.status})` });
      }
      const json = (await upstream.json()) as { text?: string };
      await db
        .insertInto('voice_usage')
        .values({
          id: crypto.randomUUID(),
          user_id: req.auth!.user.id,
          kind: 'stt',
          duration_seconds: estSeconds,
          created_at: nowIso,
        })
        .execute();
      return { text: json.text ?? '', durationSeconds: estSeconds };
    }
  );

  app.post(
    '/api/voice/synthesize',
    { preHandler: [authenticate, verifyCsrf] },
    async (req, reply) => {
      const body = synthesizeSchema.parse(req.body);
      const [settings, ssrfPolicy, usedSeconds] = await Promise.all([
        getSetting<VoiceSettings>(db, 'voice_settings', DEFAULT_VOICE_SETTINGS),
        getSetting<SsrfPolicy>(db, 'ssrf_policy', DEFAULT_SSRF_POLICY),
        getVoiceUsedSecondsToday(db, req.auth!.user.id, nowFn),
      ]);

      if (!settings.enabled) {
        return reply.code(400).send({ error: 'Server voice synthesis is not enabled' });
      }
      if (usedSeconds >= settings.maxVoiceMinutesPerPeriod * 60) {
        return reply.code(429).send({ error: 'Daily voice quota exceeded' });
      }

      const estSeconds = Math.max(1, Math.round(body.text.length / 15));
      const nowIso = nowFn().toISOString();
      const chosenVoice =
        settings.allowUserVoiceSelection && body.voice ? body.voice : undefined;

      if (settings.ttsProvider === 'openai') {
        const base = normalizeVoiceBaseUrl(settings.openaiBaseUrl, 'https://api.openai.com');
        const targetUrl = `${base}/v1/audio/speech`;
        await validateConnectionUrl(targetUrl, ssrfPolicy);

        const decrypted = tryDecryptSecret(settings.openaiKeyEncrypted, config.encryptionKey);
        if (!decrypted.ok) {
          return reply.code(500).send({ error: 'Configured OpenAI voice key could not be decrypted' });
        }

        const upstream = await ssrfSafeFetch(targetUrl, ssrfPolicy, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(decrypted.value ? { Authorization: `Bearer ${decrypted.value}` } : {}),
          },
          body: JSON.stringify({
            model: settings.openaiTtsModel || 'tts-1',
            voice: chosenVoice || settings.openaiTtsVoice || 'alloy',
            input: body.text,
            response_format: 'mp3',
          }),
        });
        if (!upstream.ok) {
          return reply.code(502).send({ error: `TTS upstream error (HTTP ${upstream.status})` });
        }
        const audio = Buffer.from(await upstream.arrayBuffer());
        await db
          .insertInto('voice_usage')
          .values({
            id: crypto.randomUUID(),
            user_id: req.auth!.user.id,
            kind: 'tts',
            duration_seconds: estSeconds,
            created_at: nowIso,
          })
          .execute();
        reply.header('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
        reply.header('Cache-Control', 'no-store');
        return reply.send(audio);
      }

      const voiceId = chosenVoice || settings.elevenlabsVoiceId || '21m00Tcm4TlvDq8ikWAM';
      const targetUrl = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
      await validateConnectionUrl(targetUrl, ssrfPolicy);

      const decrypted = tryDecryptSecret(settings.elevenlabsKeyEncrypted, config.encryptionKey);
      if (!decrypted.ok || !decrypted.value) {
        return reply.code(400).send({ error: 'ElevenLabs API key is not configured' });
      }

      const upstream = await ssrfSafeFetch(targetUrl, ssrfPolicy, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': decrypted.value,
        },
        body: JSON.stringify({
          text: body.text,
          model_id: settings.elevenlabsModelId || 'eleven_multilingual_v2',
        }),
      });
      if (!upstream.ok) {
        return reply.code(502).send({ error: `ElevenLabs TTS error (HTTP ${upstream.status})` });
      }
      const audio = Buffer.from(await upstream.arrayBuffer());
      await db
        .insertInto('voice_usage')
        .values({
          id: crypto.randomUUID(),
          user_id: req.auth!.user.id,
          kind: 'tts',
          duration_seconds: estSeconds,
          created_at: nowIso,
        })
        .execute();
      reply.header('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
      reply.header('Cache-Control', 'no-store');
      return reply.send(audio);
    }
  );
}
