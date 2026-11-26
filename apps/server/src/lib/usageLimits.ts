import crypto from 'node:crypto';
import type { Kysely } from 'kysely';
import {
  type DatabaseSchema,
  DEFAULT_USAGE_LIMITS_POLICY,
  getSetting,
  type UsageLimitsPolicy,
  type UsagePeriod,
  type UserUsageOverridesTable,
} from '../db/index.js';

export interface UsageMeterStatus {
  enabled: boolean;
  limit: number | null;
  used: number;
  period: UsagePeriod;
  resetsAt: string;
  remaining: number | null;
}

export interface UserUsageSummary {
  exempt: boolean;
  mode: 'global' | 'custom' | 'unlimited';
  messages: UsageMeterStatus;
  tokens: UsageMeterStatus;
  blockedMeter: 'messages' | 'tokens' | null;
  resetsAt: string | null;
}

export function getUsageWindowBounds(
  period: UsagePeriod,
  now: Date
): { windowStart: string; resetsAt: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();

  if (period === 'day') {
    const start = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, m, d + 1, 0, 0, 0, 0));
    return { windowStart: start.toISOString(), resetsAt: end.toISOString() };
  }

  if (period === 'week') {
    const dayOfWeek = now.getUTCDay(); // 0=Sun, 1=Mon, ...
    const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const start = new Date(Date.UTC(y, m, d - daysSinceMonday, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, m, d - daysSinceMonday + 7, 0, 0, 0, 0));
    return { windowStart: start.toISOString(), resetsAt: end.toISOString() };
  }

  const start = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(y, m + 1, 1, 0, 0, 0, 0));
  return { windowStart: start.toISOString(), resetsAt: end.toISOString() };
}

export function estimateTokensFromText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export async function getUsageLimitsPolicy(db: Kysely<DatabaseSchema>): Promise<UsageLimitsPolicy> {
  return getSetting<UsageLimitsPolicy>(db, 'usage_limits_policy', DEFAULT_USAGE_LIMITS_POLICY);
}

interface ResolvedUserQuotaWindows {
  mode: 'global' | 'custom' | 'unlimited';
  isUnlimited: boolean;
  msgEnabled: boolean;
  msgLimit: number | null;
  msgPeriod: UsagePeriod;
  msgBounds: { windowStart: string; resetsAt: string };
  msgEffectiveStart: string;
  tokEnabled: boolean;
  tokLimit: number | null;
  tokPeriod: UsagePeriod;
  tokBounds: { windowStart: string; resetsAt: string };
  tokEffectiveStart: string;
  earliestStart: string;
}

function resolveUserQuotaWindows(
  user: { role: 'admin' | 'user' },
  policy: UsageLimitsPolicy,
  override: UserUsageOverridesTable | null | undefined,
  now: Date
): ResolvedUserQuotaWindows {
  const mode = override?.mode ?? 'global';
  const isUnlimited =
    mode === 'unlimited' ||
    (mode === 'global' && user.role === 'admin' && !policy.applyToAdmins);

  const msgEnabled = isUnlimited
    ? false
    : mode === 'custom'
      ? Number(override?.messages_enabled) === 1
      : policy.messagesEnabled;
  const msgLimit = msgEnabled
    ? (mode === 'custom' ? override?.messages_limit ?? null : policy.messagesLimit)
    : null;
  const msgPeriod: UsagePeriod =
    mode === 'custom' ? override?.messages_period ?? 'day' : policy.messagesPeriod;

  const tokEnabled = isUnlimited
    ? false
    : mode === 'custom'
      ? Number(override?.tokens_enabled) === 1
      : policy.tokensEnabled;
  const tokLimit = tokEnabled
    ? (mode === 'custom' ? override?.tokens_limit ?? null : policy.tokensLimit)
    : null;
  const tokPeriod: UsagePeriod =
    mode === 'custom' ? override?.tokens_period ?? 'day' : policy.tokensPeriod;

  const msgBounds = getUsageWindowBounds(msgPeriod, now);
  const tokBounds = getUsageWindowBounds(tokPeriod, now);

  const resetBefore = override?.reset_before ?? '';
  const msgEffectiveStart =
    resetBefore && resetBefore > msgBounds.windowStart ? resetBefore : msgBounds.windowStart;
  const tokEffectiveStart =
    resetBefore && resetBefore > tokBounds.windowStart ? resetBefore : tokBounds.windowStart;
  const earliestStart =
    msgEffectiveStart < tokEffectiveStart ? msgEffectiveStart : tokEffectiveStart;

  return {
    mode,
    isUnlimited,
    msgEnabled,
    msgLimit,
    msgPeriod,
    msgBounds,
    msgEffectiveStart,
    tokEnabled,
    tokLimit,
    tokPeriod,
    tokBounds,
    tokEffectiveStart,
    earliestStart,
  };
}

function buildUsageSummary(
  win: ResolvedUserQuotaWindows,
  events: Array<{ input_tokens: number | string; output_tokens: number | string; created_at: string }>
): UserUsageSummary {
  let messagesUsed = 0;
  let tokensUsed = 0;
  for (const ev of events) {
    if (ev.created_at >= win.msgEffectiveStart) {
      messagesUsed += 1;
    }
    if (ev.created_at >= win.tokEffectiveStart) {
      tokensUsed += Number(ev.input_tokens || 0) + Number(ev.output_tokens || 0);
    }
  }

  const msgBlocked = win.msgEnabled && win.msgLimit !== null && messagesUsed >= win.msgLimit;
  const tokBlocked = win.tokEnabled && win.tokLimit !== null && tokensUsed >= win.tokLimit;
  const blockedMeter = msgBlocked ? 'messages' : tokBlocked ? 'tokens' : null;
  const resetsAt = msgBlocked
    ? win.msgBounds.resetsAt
    : tokBlocked
      ? win.tokBounds.resetsAt
      : null;

  return {
    exempt: win.isUnlimited,
    mode: win.mode,
    messages: {
      enabled: win.msgEnabled,
      limit: win.msgLimit,
      used: messagesUsed,
      period: win.msgPeriod,
      resetsAt: win.msgBounds.resetsAt,
      remaining: win.msgLimit !== null ? Math.max(0, win.msgLimit - messagesUsed) : null,
    },
    tokens: {
      enabled: win.tokEnabled,
      limit: win.tokLimit,
      used: tokensUsed,
      period: win.tokPeriod,
      resetsAt: win.tokBounds.resetsAt,
      remaining: win.tokLimit !== null ? Math.max(0, win.tokLimit - tokensUsed) : null,
    },
    blockedMeter,
    resetsAt,
  };
}

export async function computeUserUsageSummary(params: {
  db: Kysely<DatabaseSchema>;
  user: { id: string; role: 'admin' | 'user' };
  policy?: UsageLimitsPolicy;
  override?: UserUsageOverridesTable | null;
  nowFn?: () => Date;
}): Promise<UserUsageSummary> {
  const now = (params.nowFn ?? (() => new Date()))();
  const policy = params.policy ?? (await getUsageLimitsPolicy(params.db));
  const override =
    params.override !== undefined
      ? params.override
      : await params.db
          .selectFrom('user_usage_overrides')
          .selectAll()
          .where('user_id', '=', params.user.id)
          .executeTakeFirst();

  const win = resolveUserQuotaWindows(params.user, policy, override, now);
  const events = await params.db
    .selectFrom('usage_events')
    .select(['input_tokens', 'output_tokens', 'created_at'])
    .where('user_id', '=', params.user.id)
    .where('created_at', '>=', win.earliestStart)
    .execute();

  return buildUsageSummary(win, events);
}

/** Computes usage summaries for all users in a single bounded usage_events query. */
export async function computeAllUsersUsageSummaries(params: {
  db: Kysely<DatabaseSchema>;
  users: Array<{ id: string; role: 'admin' | 'user' }>;
  overrideMap: Map<string, UserUsageOverridesTable>;
  policy: UsageLimitsPolicy;
  nowFn?: () => Date;
}): Promise<Map<string, UserUsageSummary>> {
  const result = new Map<string, UserUsageSummary>();
  if (params.users.length === 0) return result;

  const now = (params.nowFn ?? (() => new Date()))();
  const windows = new Map<string, ResolvedUserQuotaWindows>();
  let globalEarliest: string | null = null;

  for (const user of params.users) {
    const win = resolveUserQuotaWindows(
      user,
      params.policy,
      params.overrideMap.get(user.id) ?? null,
      now
    );
    windows.set(user.id, win);
    if (globalEarliest === null || win.earliestStart < globalEarliest) {
      globalEarliest = win.earliestStart;
    }
  }

  const allEvents = globalEarliest
    ? await params.db
        .selectFrom('usage_events')
        .select(['user_id', 'input_tokens', 'output_tokens', 'created_at'])
        .where('created_at', '>=', globalEarliest)
        .execute()
    : [];

  const eventsByUser = new Map<
    string,
    Array<{ input_tokens: number; output_tokens: number; created_at: string }>
  >();
  for (const ev of allEvents) {
    const list = eventsByUser.get(ev.user_id);
    if (list) {
      list.push(ev);
    } else {
      eventsByUser.set(ev.user_id, [ev]);
    }
  }

  for (const user of params.users) {
    const win = windows.get(user.id)!;
    result.set(user.id, buildUsageSummary(win, eventsByUser.get(user.id) ?? []));
  }
  return result;
}

export async function recordUsageEvent(params: {
  db: Kysely<DatabaseSchema>;
  userId: string;
  connectionId: string | null;
  modelId: string | null;
  inputTokens: number;
  outputTokens: number;
  isEstimated: boolean;
  nowFn?: () => Date;
}): Promise<void> {
  const now = (params.nowFn ?? (() => new Date()))();
  await params.db
    .insertInto('usage_events')
    .values({
      id: crypto.randomUUID(),
      user_id: params.userId,
      connection_id: params.connectionId,
      model_id: params.modelId,
      input_tokens: Math.max(0, Math.trunc(params.inputTokens)),
      output_tokens: Math.max(0, Math.trunc(params.outputTokens)),
      is_estimated: params.isEstimated ? 1 : 0,
      created_at: now.toISOString(),
    })
    .execute();
}
