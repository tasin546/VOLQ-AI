import type { Kysely } from 'kysely';
import {
  type DatabaseSchema,
  DEFAULT_SKILLS_LIMITS,
  getSetting,
  type SkillsLimits,
  type SkillsTable,
} from '../db/index.js';

export class SkillLimitError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function getSkillsLimits(db: Kysely<DatabaseSchema>): Promise<SkillsLimits> {
  return getSetting<SkillsLimits>(db, 'skills_limits', DEFAULT_SKILLS_LIMITS);
}

/**
 * Resolve accessible enabled skills for a chat or comparison prompt, respecting
 * admin-configured `maxSkillsPerMessage`, and format the system prompt block.
 */
export async function resolveSkillsForPrompt(params: {
  db: Kysely<DatabaseSchema>;
  userId: string;
  skillIds?: string[];
}): Promise<{
  skills: SkillsTable[];
  promptBlock: string;
  limits: SkillsLimits;
}> {
  const { db, userId, skillIds } = params;
  const limits = await getSkillsLimits(db);

  if (skillIds !== undefined) {
    const uniqueIds = Array.from(new Set(skillIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { skills: [], promptBlock: '', limits };
    }
    if (uniqueIds.length > limits.maxSkillsPerMessage) {
      throw new SkillLimitError(
        `You can apply at most ${limits.maxSkillsPerMessage} skill(s) per message.`
      );
    }

    const rows = await db
      .selectFrom('skills')
      .selectAll()
      .where('id', 'in', uniqueIds)
      .where('enabled', '=', 1)
      .where((eb) =>
        eb.or([
          eb('owner_user_id', '=', userId),
          eb('shared', '=', 1),
          eb('owner_user_id', 'is', null),
        ])
      )
      .execute();

    const byId = new Map(rows.map((r) => [r.id, r]));
    const ordered = uniqueIds
      .map((id) => byId.get(id))
      .filter((r): r is SkillsTable => Boolean(r));
    if (ordered.length !== uniqueIds.length) {
      throw new SkillLimitError('One or more selected skills are unavailable or disabled.');
    }
    return {
      skills: ordered,
      promptBlock: formatSkillsBlock(ordered),
      limits,
    };
  }

  const autoRows = await db
    .selectFrom('skills')
    .selectAll()
    .where('enabled', '=', 1)
    .where((eb) =>
      eb.or([
        eb('owner_user_id', '=', userId),
        eb('shared', '=', 1),
        eb('owner_user_id', 'is', null),
      ])
    )
    .orderBy('name', 'asc')
    .limit(Math.max(1, limits.maxSkillsPerMessage))
    .execute();

  return {
    skills: autoRows,
    promptBlock: formatSkillsBlock(autoRows),
    limits,
  };
}

export function formatSkillsBlock(
  skills: Array<Pick<SkillsTable, 'name' | 'description' | 'content'>>
): string {
  if (skills.length === 0) return '';
  return (
    '## Active Skills & Guidelines\n' +
    skills
      .map(
        (s) =>
          `### Skill: ${s.name}\n${s.description ? s.description + '\n' : ''}Instructions:\n${s.content}`
      )
      .join('\n\n')
  );
}
