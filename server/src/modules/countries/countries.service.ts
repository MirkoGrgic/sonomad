import type { CountryArtists, CountryDetails } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import { AppError } from '../../errors.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { countArtists, findArtists, findCountry } from './countries.repository.ts';

const PAGE_SIZE = 20;

export async function getCountry(
  db: Queryable,
  code: string,
  providers: ProviderName[],
): Promise<CountryDetails> {
  const country = await findCountry(db, code, providers);
  if (!country) throw new AppError(404, 'NOT_FOUND', 'This country does not exist.');
  return country;
}

/** A page after the last one is empty. */
export async function getCountryArtists(
  db: Queryable,
  code: string,
  page: number,
  providers: ProviderName[],
): Promise<CountryArtists> {
  const [count, artists] = await Promise.all([
    countArtists(db, code, providers),
    findArtists(db, code, providers, { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
  ]);
  return { artists, page, pageCount: Math.ceil(count / PAGE_SIZE) };
}
