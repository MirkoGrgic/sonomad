import type { MapResponse } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import { findMapCountries } from './map.repository.ts';

export async function getMap(db: Queryable): Promise<MapResponse> {
  return { countries: await findMapCountries(db) };
}
