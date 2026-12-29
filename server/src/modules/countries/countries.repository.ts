import type { CountryArtists, CountryDetails } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { candidates, parameters } from '../discovery/candidates.repository.ts';

export async function findCountry(
  db: Queryable,
  code: string,
  providers: ProviderName[],
): Promise<CountryDetails | undefined> {
  const { rows } = await db.query<Pick<CountryDetails, 'code' | 'description'>>(
    `select code, case when description is not null then json_build_object(
       'text', description, 'source', description_source, 'url', description_url) end as description
     from countries where code = $1`,
    [code],
  );
  const country = rows[0];
  if (!country) return undefined;
  const genres = await db.query<CountryDetails['genres'][number]>(
    `with m as materialized (select a.id ${candidates({ providers })})
     select g.slug, g.name, count(distinct m.id) as count
     from m
     join artist_genres ag on ag.artist_id = m.id
     join genres own on own.id = ag.genre_id
     join genres g on g.id = coalesce(own.parent_id, own.id)
     group by g.id
     order by count desc, g.name`,
    parameters({ filters: { country: code }, providers }),
  );
  return { ...country, genres: genres.rows };
}

export async function countArtists(
  db: Queryable,
  code: string,
  providers: ProviderName[],
): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    `select count(*) as count ${candidates({ providers })}`,
    parameters({ filters: { country: code }, providers }),
  );
  return rows[0]!.count;
}

export async function findArtists(
  db: Queryable,
  code: string,
  providers: ProviderName[],
  { limit, offset }: { limit: number; offset: number },
): Promise<CountryArtists['artists']> {
  // The order of the Unicode standard puts "Šaban" beside "Saban" and ignores case.
  const { rows } = await db.query<CountryArtists['artists'][number]>(
    `select a.id, a.name ${candidates({ providers })}
     order by a.name collate "unicode", a.id
     limit $10 offset $11`,
    [...parameters({ filters: { country: code }, providers }), limit, offset],
  );
  return rows;
}
