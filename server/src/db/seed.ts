import { artworks, neutralArtworks } from '@sonomad/shared';
import type { ChallengeSeed } from './challengeData.ts';
import type { Geography } from './geographyData.ts';
import type { Pool, Queryable } from './pool.ts';
import { withTransaction } from './transaction.ts';

export interface SeedResult {
  regions: number;
  countries: number;
  overrides: number;
}

/**
 * Inserts what is missing and returns the number of new rows. Existing rows stay as they are,
 * because an administrator may have edited them.
 */
export function seedGeography(pool: Pool, geography: Geography): Promise<SeedResult> {
  return withTransaction(pool, async (client) => {
    const newRegions = await insertRegions(client, geography);
    const newCountries = await insertCountries(client, geography);
    await insertExtraRegions(client, geography, newRegions, newCountries);
    const overrides = await insertOverrides(client, geography);
    return { regions: newRegions.size, countries: newCountries.size, overrides };
  });
}

async function insertRegions(client: Queryable, { regions }: Geography): Promise<Set<string>> {
  const { rows } = await client.query<{ slug: string }>(
    `insert into regions (slug, name, kind, color)
     select slug, name, kind, color
     from jsonb_to_recordset($1::jsonb) as r (slug text, name text, kind text, color text)
     where not exists (select 1 from deleted_items d where d.kind = 'region' and d.key = slug)
     on conflict (slug) do nothing
     returning slug`,
    [JSON.stringify(regions)],
  );
  return new Set(rows.map((row) => row.slug));
}

async function insertCountries(client: Queryable, { countries }: Geography): Promise<Set<string>> {
  const { rows } = await client.query<{ code: string }>(
    `insert into countries (code, numeric_code, name, continent, main_region_id, latitude, longitude)
     select c.code, c."numericCode", c.name, c.continent, r.id, c.latitude, c.longitude
     from jsonb_to_recordset($1::jsonb) as c (
       code text, "numericCode" text, name text, continent text, "mainRegionSlug" text,
       latitude numeric, longitude numeric
     )
     join regions r on r.slug = c."mainRegionSlug"
     on conflict (code) do nothing
     returning code`,
    [JSON.stringify(countries)],
  );
  return new Set(rows.map((row) => row.code));
}

/** Links only new regions or new countries, so that a link removed by hand does not come back. */
async function insertExtraRegions(
  client: Queryable,
  { regions }: Geography,
  newRegions: Set<string>,
  newCountries: Set<string>,
): Promise<void> {
  const links = regions
    .filter((region) => region.kind === 'extra')
    .flatMap((region) => region.countries.map((code) => ({ slug: region.slug, code })))
    .filter(({ slug, code }) => newRegions.has(slug) || newCountries.has(code));

  await client.query(
    `insert into country_regions (country_code, region_id)
     select l.code, r.id
     from jsonb_to_recordset($1::jsonb) as l (slug text, code text)
     join regions r on r.slug = l.slug
     on conflict do nothing`,
    [JSON.stringify(links)],
  );
}

async function insertOverrides(client: Queryable, { overrides }: Geography): Promise<number> {
  const { rowCount } = await client.query(
    `insert into country_overrides (source_code, target_country_code)
     select "sourceCode", "targetCountryCode"
     from jsonb_to_recordset($1::jsonb) as o ("sourceCode" text, "targetCountryCode" text)
     on conflict (source_code) do nothing`,
    [JSON.stringify(overrides)],
  );
  return rowCount ?? 0;
}

/** Adds the drawings and the prepared challenges. Returns the number of new challenges. */
export function seedChallenges(pool: Pool, challenges: ChallengeSeed[]): Promise<number> {
  return withTransaction(pool, async (client) => {
    await client.query(
      `insert into badge_artworks (key, name, is_neutral)
       select key, name, key = any($2::text[]) from jsonb_each_text($1::jsonb) as a (key, name)
       on conflict (key) do nothing`,
      [JSON.stringify(artworks), neutralArtworks],
    );
    const { rowCount } = await client.query(
      `insert into challenges
         (slug, title, description, rule_type, rule_params, artwork_key, metal, is_active)
       select c.slug, c.title, c.description, c.rule,
         jsonb_strip_nulls(jsonb_build_object(
           'amount', c.amount, 'region', c.region, 'continent', c.continent)),
         c.artwork, c.metal,
         -- An administrator may already use the drawing for another challenge.
         not exists (select 1 from challenges o
           where o.is_active and o.artwork_key = c.artwork and o.metal = c.metal)
       from jsonb_to_recordset($1::jsonb) as c (
         slug text, title text, description text, rule text, amount int, region text,
         continent text, artwork text, metal text, place int
       )
       where not exists (
         select 1 from deleted_items d where d.kind = 'challenge' and d.key = c.slug)
       order by c.place
       on conflict (slug) do nothing`,
      [JSON.stringify(challenges.map((challenge, place) => ({ ...challenge, place })))],
    );
    return rowCount ?? 0;
  });
}
