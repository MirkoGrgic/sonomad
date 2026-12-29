import { loadGeography } from '../db/geographyData.ts';
import { seedGeography } from '../db/seed.ts';
import type { ImportStep } from './context.ts';

/** Codes of countries that no longer exist. */
export const FORMER_COUNTRIES = ['YU', 'SU', 'XC', 'XG', 'CS'];

/** Adds missing countries and finds the country of every MusicBrainz area. */
export const geo: ImportStep = async ({ pool }) => {
  const added = await seedGeography(pool, loadGeography());
  await pool.query('drop table if exists mb.area_country');
  // Walks down from the countries. A smaller area belongs to the nearest country above it, so
  // Puerto Rico is not the United States. An area claimed by two countries at the same distance
  // stays without a country.
  await pool.query(
    `create table mb.area_country as
     with recursive roots as (
       select i.area, coalesce(o.target_country_code, i.code) as code
       from mb.iso_3166_1 i
       left join country_overrides o on o.source_code = i.code
     ),
     walk (area, code, depth) as (
       select area, code, 0 from roots
       union
       select p.child, w.code, w.depth + 1
       from walk w
       join mb.area_part p on p.parent = w.area
       where w.depth < 12 and not exists (select 1 from roots r where r.area = p.child)
     ),
     usable as (
       select area, code, min(depth) as depth, code = any($1::text[]) as former
       from walk
       where code = any($1::text[]) or code in (select code from countries)
       group by area, code
     ),
     ranked as (
       select *, rank() over (partition by area order by former, depth) as place from usable
     )
     select area, min(code) as code, bool_and(former) as former, min(depth) = 0 as is_country
     from ranked
     where place = 1
     group by area
     having count(*) = 1`,
    [FORMER_COUNTRIES],
  );
  await pool.query('create unique index on mb.area_country (area); analyze mb.area_country;');

  const { rows } = await pool.query<{ areas: number; countries: number }>(
    `select count(*) as areas, count(*) filter (where is_country) as countries
     from mb.area_country`,
  );
  return { ...added, mappedAreas: rows[0]!.areas, countryAreas: rows[0]!.countries };
};
