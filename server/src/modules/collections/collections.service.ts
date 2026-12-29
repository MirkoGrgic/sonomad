import type { Badge, CollectionDetails, Collections } from '@sonomad/shared';
import { isDuplicate } from '../../db/errors.ts';
import type { Pool, Queryable } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { awardBadges } from '../challenges/challenges.service.ts';
import * as repository from './collections.repository.ts';

export async function listCollections(
  db: Queryable,
  userId: number,
  providers: ProviderName[],
): Promise<Collections> {
  return { collections: await repository.findCollections(db, userId, providers) };
}

/** A collection of someone else looks the same as one that does not exist. */
async function findOwn(db: Queryable, userId: number, id: number) {
  const collection = await repository.findCollection(db, id, userId);
  if (!collection) throw new AppError(404, 'NOT_FOUND', 'This collection does not exist.');
  return collection;
}

async function findOwnToEdit(db: Queryable, userId: number, id: number) {
  const { isFavourites } = await findOwn(db, userId, id);
  if (isFavourites) {
    throw new AppError(403, 'FORBIDDEN', 'Favourites cannot be renamed or deleted.');
  }
}

async function withFreeName<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isDuplicate(error, 'collections_user_name_key')) throw error;
    const message = 'You already have a collection with this name.';
    throw new AppError(409, 'NAME_TAKEN', message, { name: message });
  }
}

export async function getCollection(
  db: Queryable,
  userId: number,
  id: number,
  providers: ProviderName[],
): Promise<CollectionDetails> {
  const collection = await findOwn(db, userId, id);
  return { ...collection, artists: await repository.findCollectionArtists(db, id, providers) };
}

export function createCollection(db: Queryable, userId: number, name: string): Promise<number> {
  return withFreeName(() => repository.insertCollection(db, userId, name));
}

export async function renameCollection(
  db: Queryable,
  userId: number,
  id: number,
  name: string,
): Promise<void> {
  await findOwnToEdit(db, userId, id);
  await withFreeName(() => repository.renameCollection(db, id, name));
}

export async function deleteCollection(db: Queryable, userId: number, id: number): Promise<void> {
  await findOwnToEdit(db, userId, id);
  await repository.deleteCollection(db, id);
}

/** Returns the badges that the user gets for the collection. */
export function addArtist(
  pool: Pool,
  userId: number,
  id: number,
  artistId: number,
): Promise<Badge[]> {
  return withTransaction(pool, async (client) => {
    await findOwn(client, userId, id);
    if (!(await repository.addArtist(client, id, artistId))) {
      throw new AppError(404, 'NOT_FOUND', 'This artist is not available.');
    }
    return awardBadges(client, userId);
  });
}

export async function removeArtist(
  db: Queryable,
  userId: number,
  id: number,
  artistId: number,
): Promise<void> {
  await findOwn(db, userId, id);
  await repository.removeArtist(db, id, artistId);
}
