import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { isPlayable } from './candidates.repository.ts';
import type { SimilarCandidate } from './similarity.ts';

/** Whether a published artist exists and has a genre. */
export async function findSource(
  db: Queryable,
  id: number,
): Promise<{ hasGenre: boolean } | undefined> {
  const { rows } = await db.query<{ hasGenre: boolean }>(
    `select exists (select 1 from artist_genres where artist_id = a.id) as "hasGenre"
     from artists a where a.id = $1 and a.status = 'published'`,
    [id],
  );
  return rows[0];
}

/**
 * Artists that share a main genre with the artist `id`, or its main region if `byGenre` is false,
 * with everything that their score needs.
 */
export async function findSimilarCandidates(
  db: Queryable,
  {
    id,
    byGenre,
    providers,
    except,
  }: { id: number; byGenre: boolean; providers: ProviderName[]; except: number[] },
): Promise<SimilarCandidate[]> {
  const { rows } = await db.query<SimilarCandidate>(
    `with source as (
       select c.* from artists a join countries c on c.code = a.country_code where a.id = $1),
     own as (
       select g.id, g.parent_id from artist_genres ag join genres g on g.id = ag.genre_id
       where ag.artist_id = $1),
     places as materialized (
       select c.code,
         c.code = s.code as "sameCountry",
         c.main_region_id = s.main_region_id as "sameRegion",
         c.continent = s.continent as "sameContinent",
         exists (
           select 1 from country_regions x join country_regions y on y.region_id = x.region_id
           where x.country_code = c.code and y.country_code = s.code) as "sharedExtraRegion"
       from countries c cross join source s),
     related as materialized (
       select ag.artist_id as id,
         bool_or(coalesce(g.parent_id, g.id) in (select coalesce(parent_id, id) from own)) as related,
         count(*) filter (where g.parent_id is not null) as subgenres,
         count(*) filter (where g.parent_id is not null and g.id in (select id from own)) as shared
       from artist_genres ag join genres g on g.id = ag.genre_id
       join artists published on published.id = ag.artist_id and published.status = 'published'
       group by ag.artist_id)
     select a.id, p."sameCountry", p."sameRegion", p."sameContinent", p."sharedExtraRegion",
       coalesce(r.shared, 0) as "sharedSubgenres",
       coalesce(r.subgenres - r.shared, 0)
         + (select count(*) from own where parent_id is not null) as "allSubgenres"
     from artists a
     join places p on p.code = a.country_code
     left join related r on r.id = a.id
     where a.status = 'published' and a.id <> $1 and a.id <> all($2::bigint[])
       and case when $4 then r.related else p."sameRegion" end
       and ${isPlayable(providers, '$3')}
     order by a.id`,
    [id, except, providers, byGenre],
  );
  return rows;
}
