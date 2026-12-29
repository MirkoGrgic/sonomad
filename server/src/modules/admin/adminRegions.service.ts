import { randomUUID } from 'node:crypto';
import type { AdminRegion, RegionChange } from '@sonomad/shared';
import { isDuplicate } from '../../db/errors.ts';
import type { Pool, Queryable } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import {
  deleteRegion,
  findRegion,
  insertExtraRegion,
  replaceCountries,
  updateRegion,
} from './adminRegions.repository.ts';

export async function getRegion(db: Queryable, id: number): Promise<AdminRegion> {
  const region = await findRegion(db, id);
  if (!region) throw new AppError(404, 'NOT_FOUND', 'This region does not exist.');
  return region;
}

async function withFreeName<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isDuplicate(error, 'regions_name_key')) throw error;
    const message = 'Another region already has this name.';
    throw new AppError(409, 'NAME_TAKEN', message, { name: message });
  }
}

/** The slug appears in addresses of filters, so it does not depend on the name. */
export const addRegion = (db: Queryable, name: string): Promise<number> =>
  withFreeName(() => insertExtraRegion(db, { slug: `own-${randomUUID()}`, name }));

export function changeRegion(
  pool: Pool,
  id: number,
  { countryCodes, ...change }: RegionChange,
): Promise<AdminRegion> {
  return withFreeName(() =>
    withTransaction(pool, async (client) => {
      const { kind } = await getRegion(client, id);
      if (countryCodes && kind === 'main') {
        throw new AppError(403, 'FORBIDDEN', 'Change the main region on the page of the country.');
      }
      if (change.color && kind === 'extra') {
        throw new AppError(403, 'FORBIDDEN', 'An extra region has no colour.');
      }
      await updateRegion(client, id, change);
      if (countryCodes) await replaceCountries(client, id, countryCodes);
      return getRegion(client, id);
    }),
  );
}

export function removeRegion(pool: Pool, id: number): Promise<void> {
  return withTransaction(pool, async (client) => {
    const { kind } = await getRegion(client, id);
    if (kind === 'main') {
      throw new AppError(403, 'FORBIDDEN', 'A main region cannot be deleted.');
    }
    await deleteRegion(client, id);
  });
}
