import { randomUUID } from 'node:crypto';
import type { AdminGenre, GenreChange, NewGenre } from '@sonomad/shared';
import type { Pool, Queryable } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import { normaliseName } from '../../lib/normaliseName.ts';
import { refreshPrimaryGenres } from './adminArtists.repository.ts';
import {
  deleteAlias,
  deleteGenre,
  findAliasOwner,
  findGenre,
  insertAlias,
  insertGenre,
  updateGenre,
} from './adminGenres.repository.ts';
import { findRegion } from './adminRegions.repository.ts';

const invalid = (field: string, message: string) =>
  new AppError(400, 'VALIDATION_ERROR', message, { [field]: message });

export async function getGenre(db: Queryable, id: number): Promise<AdminGenre> {
  const genre = await findGenre(db, id);
  if (!genre) throw new AppError(404, 'NOT_FOUND', 'This genre does not exist.');
  return genre;
}

async function requireMain(db: Queryable, id: number): Promise<void> {
  const parent = await findGenre(db, id);
  if (!parent || parent.parent) throw invalid('parentId', 'Choose a main genre.');
}

/** The names of an alias in a form and in the data are compared without case and accents. */
async function addName(db: Queryable, id: number, name: string, field: string): Promise<void> {
  const alias = normaliseName(name);
  const owner = await findAliasOwner(db, alias);
  if (owner !== undefined) {
    const message = `This name already belongs to ${owner}.`;
    throw new AppError(409, 'NAME_TAKEN', message, { [field]: message });
  }
  await insertAlias(db, id, alias);
}

export function addGenre(pool: Pool, { name, parentId }: NewGenre): Promise<number> {
  return withTransaction(pool, async (client) => {
    await requireMain(client, parentId);
    const id = await insertGenre(client, { slug: `own-${randomUUID()}`, name, parentId });
    await addName(client, id, name, 'name');
    return id;
  });
}

export function changeGenre(pool: Pool, id: number, change: GenreChange): Promise<AdminGenre> {
  return withTransaction(pool, async (client) => {
    const genre = await getGenre(client, id);
    const { parentId, homeRegionId } = change;
    if (parentId !== undefined && parentId !== (genre.parent?.id ?? null)) {
      // The main genres are the filters of the app and the groups of the discovery.
      if (!genre.parent) throw invalid('parentId', 'A main genre cannot become a subgenre.');
      if (parentId === null) throw invalid('parentId', 'Choose a main genre.');
      await requireMain(client, parentId);
    }
    if (homeRegionId && (await findRegion(client, homeRegionId))?.kind !== 'main') {
      throw invalid('homeRegionId', 'Choose a main region.');
    }
    await updateGenre(client, id, change);
    if (parentId !== undefined) await refreshPrimaryGenres(client, { genreId: id });
    return getGenre(client, id);
  });
}

export function removeGenre(pool: Pool, id: number): Promise<void> {
  return withTransaction(pool, async (client) => {
    const genre = await getGenre(client, id);
    if (!genre.parent) {
      throw new AppError(403, 'FORBIDDEN', 'A main genre cannot be deleted.');
    }
    await refreshPrimaryGenres(client, { artistIds: await deleteGenre(client, id) });
  });
}

export function addAlias(pool: Pool, id: number, alias: string): Promise<AdminGenre> {
  return withTransaction(pool, async (client) => {
    await getGenre(client, id);
    await addName(client, id, alias, 'alias');
    return getGenre(client, id);
  });
}

export function removeAlias(pool: Pool, id: number, alias: string): Promise<AdminGenre> {
  return withTransaction(pool, async (client) => {
    if (!(await deleteAlias(client, id, alias))) {
      throw new AppError(404, 'NOT_FOUND', 'This name does not exist.');
    }
    return getGenre(client, id);
  });
}
