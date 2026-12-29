import type { Passport } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import { findGenresHeard, findRegionProgress, findStamps } from './passport.repository.ts';

export async function getPassport(db: Queryable, userId: number): Promise<Passport> {
  const [stamps, regions, genres] = await Promise.all([
    findStamps(db, userId),
    findRegionProgress(db, userId),
    findGenresHeard(db, userId),
  ]);
  return {
    stamps: stamps.map((stamp) => ({ ...stamp, visitedAt: stamp.visitedAt.toISOString() })),
    regions,
    genres,
  };
}
