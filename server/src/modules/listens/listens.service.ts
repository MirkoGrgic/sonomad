import type { ListenCompleted, ListenStart } from '@sonomad/shared';
import type { Pool, Queryable } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import { awardBadges } from '../challenges/challenges.service.ts';
import * as repository from './listens.repository.ts';

export async function startListen(
  db: Queryable,
  userId: number,
  listen: ListenStart,
): Promise<number> {
  const id = await repository.insertListen(db, userId, listen);
  if (id === undefined) throw new AppError(404, 'NOT_FOUND', 'This track is not available.');
  return id;
}

/** The listen, the stamp and the badges are stored together or not at all. */
export function completeListen(pool: Pool, userId: number, id: number): Promise<ListenCompleted> {
  return withTransaction(pool, async (client) => {
    const country = await repository.completeListen(client, userId, id);
    if (country === undefined) {
      throw new AppError(409, 'LISTEN_NOT_COMPLETE', 'This listen cannot be completed.');
    }
    const isNew = await repository.insertStamp(client, userId, country);
    return { newStamp: isNew ? country : null, badges: await awardBadges(client, userId) };
  });
}
