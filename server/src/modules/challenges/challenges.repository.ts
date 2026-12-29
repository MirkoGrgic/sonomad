import type { Badge } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import type { Activity, Rule } from './progress.ts';

export type Challenge = Badge & Rule & { earnedAt: Date | null };

const badge = `c.id, c.title, c.description, c.artwork_key as "artworkKey", c.metal,
  c.rule_type as "ruleType"`;
const rule = `(c.rule_params ->> 'amount')::int as amount,
  c.rule_params ->> 'region' as region, c.rule_params ->> 'continent' as continent`;

/** All active challenges, and those that the user has earned before they were switched off. */
export async function findChallenges(db: Queryable, userId: number): Promise<Challenge[]> {
  const { rows } = await db.query<Challenge>(
    `select ${badge}, ${rule}, b.earned_at as "earnedAt"
     from challenges c
     left join user_badges b on b.challenge_id = c.id and b.user_id = $1
     where c.is_active or b.user_id is not null
     order by c.id`,
    [userId],
  );
  return rows;
}

/** Returns the badges that the user did not have before. */
export async function insertBadges(
  db: Queryable,
  userId: number,
  challengeIds: number[],
): Promise<Badge[]> {
  const { rows } = await db.query<Badge>(
    `with added as (
       insert into user_badges (user_id, challenge_id) select $1, unnest($2::bigint[])
       on conflict do nothing
       returning challenge_id
     )
     select ${badge} from challenges c join added on added.challenge_id = c.id order by c.id`,
    [userId, challengeIds],
  );
  return rows;
}

const EARTH_RADIUS_KM = 6371;

export async function findActivity(db: Queryable, userId: number): Promise<Activity> {
  const [countries, numbers] = [
    await db.query<Activity['countries'][number]>(
      `select c.continent,
         array(
           select r.slug from regions r where r.id = c.main_region_id
           union all
           select r.slug from regions r join country_regions cr on cr.region_id = r.id
           where cr.country_code = c.code
         ) as regions,
         exists (select 1 from passport_stamps s where s.user_id = $1 and s.country_code = c.code)
           as "isVisited",
         exists (select 1 from artists a where a.country_code = c.code and a.status = 'published')
           as "hasArtists"
       from countries c`,
      [userId],
    ),
    await db.query<Omit<Activity, 'countries'>>(
      `with heard as materialized (
         select l.artist_id, l.country_code, l.via, a.primary_genre_id,
           row_number() over by_time as place,
           lag(l.artist_id) over by_time as previous_artist,
           lag(l.country_code) over by_time as previous_country
         from listens l join artists a on a.id = l.artist_id
         where l.user_id = $1 and l.completed_at is not null
         window by_time as (order by l.completed_at, l.id)
       ),
       genres_heard as (
         select distinct g.id, g.parent_id, g.home_region_id
         from heard h
         join artist_genres ag on ag.artist_id = h.artist_id
         join genres g on g.id = ag.genre_id
       ),
       -- Several tracks of one artist are one step. Every other way to an artist ends the row.
       steps as (
         select via, count(*) filter (where via <> 'similar') over (order by place) as chain
         from heard where artist_id is distinct from previous_artist
       )
       select
         (select count(*) from heard) as listens,
         (select count(distinct primary_genre_id) from heard) as "mainGenres",
         (select count(*) from genres_heard where parent_id is not null) as subgenres,
         (select count(*) from genres_heard where home_region_id is not null) as "regionalGenres",
         (select coalesce(max(n), 0) from (
           select count(distinct country_code) as n from heard
           where primary_genre_id is not null group by primary_genre_id) g) as "genreCountries",
         (select min(n) from (
           select count(*) as n from artists a
           where a.status = 'published' and a.country_code in (select country_code from heard)
           group by a.country_code) s) as "smallestScene",
         (select coalesce(max(2 * ${EARTH_RADIUS_KM} * asin(least(1, sqrt(
             sin(radians(b.latitude - a.latitude) / 2) ^ 2
             + cos(radians(a.latitude)) * cos(radians(b.latitude))
               * sin(radians(b.longitude - a.longitude) / 2) ^ 2)))), 0)::float
           from heard h
           join countries a on a.code = h.previous_country
           join countries b on b.code = h.country_code) as "longestHaulKm",
         (select coalesce(max(n), 0) from (
           select count(*) as n from steps where via = 'similar' group by chain) c)
           as "similarChain",
         (select coalesce(max(n), 0) from (
           select count(distinct a.country_code) as n
           from collections c
           join collection_artists ca on ca.collection_id = c.id
           join artists a on a.id = ca.artist_id and a.status = 'published'
           where c.user_id = $1 group by c.id) c) as "collectionCountries"`,
      [userId],
    ),
  ];
  return { countries: countries.rows, ...numbers.rows[0]! };
}
