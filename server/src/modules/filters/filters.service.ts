import type { FilterName, FilterOption, FilterOptions, Filters } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { findOptions } from './filters.repository.ts';

/** The values of every filter, given the other active filters. */
export async function getFilterOptions(
  db: Queryable,
  filters: Filters,
  providers: ProviderName[],
): Promise<FilterOptions> {
  const find = (name: FilterName): Promise<FilterOption[]> =>
    findOptions(db, name, { ...filters, [name]: undefined }, providers);
  const [continent, region, country, genre, subgenre, type] = await Promise.all([
    find('continent'),
    find('region'),
    find('country'),
    find('genre'),
    find('subgenre'),
    find('type'),
  ]);
  return { continent, region, country, genre, subgenre, type };
}
