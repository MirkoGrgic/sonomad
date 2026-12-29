import { randomUUID } from 'node:crypto';
import type {
  AdminChallenge,
  ChallengeChange,
  ChallengeRule,
  NewChallenge,
} from '@sonomad/shared';
import { isDuplicate } from '../../db/errors.ts';
import type { Pool, Queryable } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import * as repository from './adminChallenges.repository.ts';

export async function getChallenge(db: Queryable, id: number): Promise<AdminChallenge> {
  const challenge = await repository.findChallenge(db, id);
  if (!challenge) throw new AppError(404, 'NOT_FOUND', 'This challenge does not exist.');
  return challenge;
}

/** Two active badges may not look the same. */
async function withFreeArtwork<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isDuplicate(error, 'challenges_active_artwork_key')) throw error;
    const message = 'Another active challenge already has this drawing in this metal.';
    throw new AppError(409, 'ARTWORK_IN_USE', message, { artworkKey: message });
  }
}

async function checkRegion(db: Queryable, { region }: ChallengeRule): Promise<void> {
  if (region === undefined || (await repository.isRegion(db, region))) return;
  const message = 'Choose a region.';
  throw new AppError(400, 'VALIDATION_ERROR', message, { region: message });
}

export async function addChallenge(db: Queryable, challenge: NewChallenge): Promise<number> {
  const { title, description, artworkKey, metal, ...rule } = challenge;
  await checkRegion(db, rule);
  const slug = `own-${randomUUID()}`;
  return withFreeArtwork(() =>
    repository.insertChallenge(db, { slug, title, description, rule, artworkKey, metal }),
  );
}

export async function changeChallenge(
  db: Queryable,
  id: number,
  change: ChallengeChange,
): Promise<AdminChallenge> {
  await getChallenge(db, id);
  if (change.rule) await checkRegion(db, change.rule);
  await withFreeArtwork(() => repository.updateChallenge(db, id, change));
  return getChallenge(db, id);
}

export function removeChallenge(pool: Pool, id: number): Promise<void> {
  return withTransaction(pool, async (client) => {
    const { earnedCount } = await getChallenge(client, id);
    if (earnedCount > 0) {
      const message = 'Someone already has this badge. Switch the challenge off instead.';
      throw new AppError(403, 'FORBIDDEN', message);
    }
    await repository.deleteChallenge(client, id);
  });
}
