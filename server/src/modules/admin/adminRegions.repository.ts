import type { AdminRegion } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';

const select = `select r.id, r.slug, r.name, r.kind, r.color,
    coalesce((select json_agg(json_build_object('code', c.code, 'name', c.name) order by c.name)
      from countries c
      where case when r.kind = 'main' then c.main_region_id = r.id
        else exists (select 1 from country_regions cr
          where cr.region_id = r.id and cr.country_code = c.code) end), '[]') as countries
  from regions r`;

export async function findRegions(db: Queryable): Promise<AdminRegion[]> {
  const { rows } = await db.query<AdminRegion>(
    `${select} order by (r.kind = 'extra'), r.name`,
  );
  return rows;
}

export async function findRegion(db: Queryable, id: number): Promise<AdminRegion | undefined> {
  const { rows } = await db.query<AdminRegion>(`${select} where r.id = $1`, [id]);
  return rows[0];
}

export async function insertExtraRegion(
  db: Queryable,
  region: { slug: string; name: string },
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `insert into regions (slug, name, kind) values ($1, $2, 'extra') returning id`,
    [region.slug, region.name],
  );
  return rows[0]!.id;
}

export async function updateRegion(
  db: Queryable,
  id: number,
  { name, color }: { name?: string | undefined; color?: string | undefined },
): Promise<void> {
  await db.query(
    'update regions set name = coalesce($2, name), color = coalesce($3, color) where id = $1',
    [id, name ?? null, color ?? null],
  );
}

/** Returns the number of countries that exist. */
export async function replaceCountries(
  db: Queryable,
  regionId: number,
  codes: string[],
): Promise<void> {
  await db.query('delete from country_regions where region_id = $1', [regionId]);
  await db.query(
    `insert into country_regions (country_code, region_id)
     select code, $1 from countries where code = any($2::text[])`,
    [regionId, codes],
  );
}

export async function deleteRegion(db: Queryable, id: number): Promise<void> {
  await db.query(
    `insert into deleted_items (kind, key) select 'region', slug from regions where id = $1
     on conflict do nothing`,
    [id],
  );
  await db.query('delete from regions where id = $1', [id]);
}
