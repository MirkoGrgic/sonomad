import type { AdminCountry, AdminCountryRow } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import { AppError } from '../../errors.ts';

const columns = `c.code, c.name,
  json_build_object('id', r.id, 'name', r.name, 'color', r.color) as region,
  coalesce((select json_agg(json_build_object('id', e.id, 'name', e.name) order by e.name)
    from country_regions cr join regions e on e.id = cr.region_id
    where cr.country_code = c.code), '[]') as "extraRegions",
  (select count(*) from artists a where a.country_code = c.code and a.status = 'published')
    as "artistCount"`;
const from = 'from countries c join regions r on r.id = c.main_region_id';

export async function findCountries(db: Queryable): Promise<AdminCountryRow[]> {
  const { rows } = await db.query<AdminCountryRow>(
    `select ${columns} ${from} order by c.name collate "unicode"`,
  );
  return rows;
}

export async function findCountry(db: Queryable, code: string): Promise<AdminCountry | undefined> {
  const { rows } = await db.query<AdminCountry>(
    `select ${columns},
       case when c.description is not null then json_build_object('text', c.description,
         'source', c.description_source, 'url', c.description_url) end as description
     ${from} where c.code = $1`,
    [code],
  );
  return rows[0];
}

export async function requireCountry(db: Queryable, code: string): Promise<AdminCountry> {
  const country = await findCountry(db, code);
  if (country) return country;
  const message = 'This country does not exist.';
  throw new AppError(404, 'NOT_FOUND', message, { countryCode: message });
}

/** Without a text, the next import takes the one from Wikipedia again. */
export async function saveCountryDescription(
  db: Queryable,
  code: string,
  text: string | null,
): Promise<void> {
  await db.query(
    `update countries set description = $2, description_url = null,
       description_source = case when $2::text is null then null else 'admin' end
     where code = $1`,
    [code, text],
  );
}

export async function saveMainRegion(db: Queryable, code: string, id: number): Promise<void> {
  await db.query('update countries set main_region_id = $2 where code = $1', [code, id]);
}

export async function replaceExtraRegions(
  db: Queryable,
  code: string,
  ids: number[],
): Promise<void> {
  await db.query('delete from country_regions where country_code = $1', [code]);
  await db.query(
    `insert into country_regions (country_code, region_id)
     select $1, id from regions where id = any($2::bigint[]) and kind = 'extra'`,
    [code, ids],
  );
}
