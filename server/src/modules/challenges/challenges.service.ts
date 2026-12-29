import type { Badge, MyBadges } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import { findActivity, findChallenges, insertBadges } from './challenges.repository.ts';
import { progressOf } from './progress.ts';

export async function listBadges(db: Queryable, userId: number): Promise<MyBadges> {
  const challenges = await findChallenges(db, userId);
  const activity = await findActivity(db, userId);
  const badges = challenges.map((challenge) => {
    const { id, title, description, artworkKey, metal, ruleType, earnedAt } = challenge;
    return {
      ...{ id, title, description, artworkKey, metal, ruleType },
      ...progressOf(challenge, activity),
      earnedAt: earnedAt?.toISOString() ?? null,
    };
  });
  return { badges };
}

/** Gives the user the badges of all challenges that are completed now, and returns the new ones. */
export async function awardBadges(db: Queryable, userId: number): Promise<Badge[]> {
  const open = (await findChallenges(db, userId)).filter(({ earnedAt }) => !earnedAt);
  if (open.length === 0) return [];
  const activity = await findActivity(db, userId);
  const completed = open.filter((challenge) => {
    const { progress, needed } = progressOf(challenge, activity);
    return progress >= needed;
  });
  if (completed.length === 0) return [];
  return insertBadges(
    db,
    userId,
    completed.map(({ id }) => id),
  );
}
