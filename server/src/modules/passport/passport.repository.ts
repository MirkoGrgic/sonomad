import type { Passport, Stamp } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';

export async function findStamps(
  db: Queryable,
  userId: number,
): Promise<(Omit<Stamp, 'visitedAt'> & { visitedAt: Date })[]> {
  const { rows } = await db.query<Omit<Stamp, 'visitedAt'> & { visitedAt: Date }>(
    `select c.code, c.name, json_build_object('slug', r.slug, 'color', r.color) as region,
       s.first_visited_at as "visitedAt"
     from passport_stamps s
     join countries c on c.code = s.country_code
     join regions r on r.id = c.main_region_id
     where s.user_id = $1
     order by s.first_visited_at, c.name`,
    [userId],
  );
  return rows;
}

/** A visited country counts in the total even if it has no published artist any more. */
export async function findRegionProgress(
  db: Queryable,
  userId: number,
): Promise<Passport['regions']> {
  const { rows } = await db.query<Passport['regions'][number]>(
    `with places as (
       select c.main_region_id as region_id,
         exists (select 1 from passport_stamps s where s.user_id = $1 and s.country_code = c.code)
           as is_visited,
         exists (select 1 from artists a where a.country_code = c.code and a.status = 'published')
           as has_artists
       from countries c
     )
     select r.slug, r.name, r.color,
       count(*) filter (where p.is_visited) as visited,
       count(*) filter (where p.is_visited or p.has_artists) as total
     from regions r join places p on p.region_id = r.id
     where r.kind = 'main'
     group by r.id
     order by r.name`,
    [userId],
  );
  return rows;
}

export async function findGenresHeard(db: Queryable, userId: number): Promise<string[]> {
  const { rows } = await db.query<{ name: string }>(
    `select g.name from listens l
     join artists a on a.id = l.artist_id
     join genres g on g.id = a.primary_genre_id
     where l.user_id = $1 and l.completed_at is not null
     group by g.id order by count(*) desc, g.name`,
    [userId],
  );
  return rows.map(({ name }) => name);
}
