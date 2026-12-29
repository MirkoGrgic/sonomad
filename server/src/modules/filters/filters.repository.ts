import type { FilterName, FilterOption, Filters } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { candidates, parameters } from '../discovery/candidates.repository.ts';

/** Value, name and the joined tables of every filter. The candidates are in `m`. */
const sources: Record<FilterName, { value: string; name: string; join: string; where?: string }> = {
  continent: { value: 'm.continent', name: 'm.continent', join: '' },
  region: {
    value: 'r.slug',
    name: 'r.name',
    join: `join lateral (
      select m.main_region_id as id
      union select region_id from country_regions where country_code = m.country_code) place on true
      join regions r on r.id = place.id`,
  },
  country: { value: 'm.country_code', name: 'm.country_name', join: '' },
  genre: {
    value: 'g.slug',
    name: 'g.name',
    join: `join artist_genres ag on ag.artist_id = m.id
      join genres own on own.id = ag.genre_id
      join genres g on g.id = coalesce(own.parent_id, own.id)`,
    // Together with a subgenre only its own genre makes sense, and the other way round.
    where: '($9::text is null or g.id = (select parent_id from genres where slug = $9))',
  },
  subgenre: {
    value: 'g.slug',
    name: 'g.name',
    join: `join artist_genres ag on ag.artist_id = m.id
      join genres g on g.id = ag.genre_id and g.parent_id is not null`,
    where: '($8::text is null or g.parent_id = (select id from genres where slug = $8))',
  },
  type: { value: 'm.type', name: 'm.type', join: '', where: 'm.type is not null' },
};

/** The values of one filter that lead to an artist. `filters` holds the other active filters. */
export async function findOptions(
  db: Queryable,
  name: FilterName,
  filters: Filters,
  providers: ProviderName[],
): Promise<FilterOption[]> {
  const { value, name: label, join, where = 'true' } = sources[name];
  const { rows } = await db.query<FilterOption>(
    `with m as materialized (
       select a.id, a.type, a.country_code, c.name as country_name, c.continent, c.main_region_id
       ${candidates({ providers })})
     select ${value} as value, ${label} as name, count(distinct m.id) as count
     from m ${join}
     where ${where}
     group by 1, 2
     order by count desc, name`,
    parameters({ filters, providers }),
  );
  return rows;
}
