import type { MapCountry } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';

export async function findMapCountries(db: Queryable): Promise<MapCountry[]> {
  const { rows } = await db.query<MapCountry>(
    `select
       c.code,
       c.numeric_code as "numericCode",
       c.name,
       c.latitude::float8 as latitude,
       c.longitude::float8 as longitude,
       json_build_object('slug', r.slug, 'name', r.name, 'color', r.color) as region,
       coalesce(a.count, 0) as "artistCount"
     from countries c
     join regions r on r.id = c.main_region_id
     left join (
       select country_code, count(*) as count
       from artists
       where status = 'published'
       group by country_code
     ) a on a.country_code = c.code
     order by c.name`,
  );
  return rows;
}
