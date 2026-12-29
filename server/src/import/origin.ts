import type { Pool } from '../db/pool.ts';
import type { ImportStep } from './context.ts';
import { type Place, resolveFormerCountry } from './originRules.ts';
import { firstString, itemIds, parseEntities, PROPERTY, type WikidataEntity } from './wikidataEntity.ts';
import { chunk, createWikimediaClient, wikimediaUrl } from './wikimedia.ts';

const ENTITIES_PER_CALL = 50;

interface PendingArtist {
  id: number;
  type: 'solo' | 'band' | null;
  country_code: string | null;
  entity_id: string;
}

/** Fetches Wikidata entities, stores the second opinion on the origin and decides former countries. */
export const origin: ImportStep = async ({ pool, config, log }) => {
  const get = createWikimediaClient(config);
  const { rows: pending } = await pool.query<PendingArtist>(
    `select a.id, a.type, a.country_code, w.entity_id
     from artist_wikidata w join artists a on a.id = w.artist_id
     where w.fetched_at is null and not a.is_edited
     order by a.id`,
  );
  const places = await createPlaceIndex(pool);

  async function fetchEntities(ids: string[], props: string) {
    const url = wikimediaUrl('www.wikidata.org', {
      action: 'wbgetentities',
      ids: ids.join('|'),
      props,
      languages: 'en',
      sitefilter: 'enwiki',
    });
    return parseEntities(await get(url));
  }

  let fetched = 0;
  for (const batch of chunk(pending, ENTITIES_PER_CALL)) {
    const entities = await fetchEntities(
      [...new Set(batch.map((artist) => artist.entity_id))],
      'claims|sitelinks',
    );
    const found = batch.flatMap((artist) => {
      const entity = entities.get(artist.entity_id);
      return entity ? [{ artist, entity, cityId: cityOf(entity, artist.type) }] : [];
    });

    // Places that MusicBrainz does not know are read from Wikidata.
    const unknown = [...new Set(found.map(({ cityId }) => cityId))].filter(
      (id): id is string => id !== null && !places.cities.has(id),
    );
    for (const ids of chunk(unknown, ENTITIES_PER_CALL)) {
      for (const [id, entity] of await fetchEntities(ids, 'claims|labels')) {
        const countries = itemIds(entity, PROPERTY.country);
        places.cities.set(id, {
          city: entity.labels?.en?.value ?? null,
          countryCode: countries.map((c) => places.countries.get(c)).find(Boolean) ?? null,
        });
      }
    }

    await saveBatch(
      pool,
      batch.map(({ id }) => id),
      found.map(({ artist, entity, cityId }) => ({
        artistId: artist.id,
        wikipediaTitle: entity.sitelinks?.enwiki?.title ?? null,
        imageFile: firstString(entity, PROPERTY.image),
        cityId,
        city: (cityId && places.cities.get(cityId)?.city) ?? null,
        countryCode: countryOf(entity, artist, cityId, places),
      })),
    );
    fetched += batch.length;
    if (fetched % 1000 < ENTITIES_PER_CALL) log(`${fetched} of ${pending.length} entities`);
  }

  return { fetched, ...(await decideFormerCountries(pool)) };
};

interface PlaceIndex {
  cities: Map<string, { city: string | null; countryCode: string | null }>;
  countries: Map<string, string>;
}

async function createPlaceIndex(pool: Pool): Promise<PlaceIndex> {
  const { rows } = await pool.query<{
    entity_id: string;
    name: string;
    code: string;
    is_country: boolean;
  }>(
    `select w.entity_id, a.name, c.code, c.is_country
     from mb.area_wikidata w
     join mb.area a on a.id = w.area
     join mb.area_country c on c.area = w.area and not c.former`,
  );
  const index: PlaceIndex = { cities: new Map(), countries: new Map() };
  for (const row of rows) {
    index.cities.set(row.entity_id, { city: row.name, countryCode: row.code });
    if (row.is_country) index.countries.set(row.entity_id, row.code);
  }
  return index;
}

function cityOf(entity: WikidataEntity, type: PendingArtist['type']): string | null {
  const birth = itemIds(entity, PROPERTY.placeOfBirth);
  const formation = itemIds(entity, PROPERTY.placeOfFormation);
  const order = type === 'band' ? [...formation, ...birth] : [...birth, ...formation];
  return order[0] ?? null;
}

/**
 * Citizenship or country of origin, and the country of the city only when they are missing.
 * If one of several countries is the one from MusicBrainz, the sources agree.
 */
function countryOf(
  entity: WikidataEntity,
  artist: PendingArtist,
  cityId: string | null,
  places: PlaceIndex,
): string | null {
  const codes = [PROPERTY.citizenship, PROPERTY.countryOfOrigin]
    .flatMap((property) => itemIds(entity, property))
    .map((id) => places.countries.get(id))
    .filter((code) => code !== undefined);
  if (artist.country_code && codes.includes(artist.country_code)) return artist.country_code;
  return codes[0] ?? (cityId && places.cities.get(cityId)?.countryCode) ?? null;
}

interface FoundEntity {
  artistId: number;
  wikipediaTitle: string | null;
  imageFile: string | null;
  cityId: string | null;
  city: string | null;
  countryCode: string | null;
}

async function saveBatch(pool: Pool, artistIds: number[], found: FoundEntity[]): Promise<void> {
  const recordset = `jsonb_to_recordset($1::jsonb) as f ("artistId" bigint, "wikipediaTitle" text,
    "imageFile" text, "cityId" text, city text, "countryCode" text)`;
  await pool.query(
    `insert into artist_origin_evidence (artist_id, source, city, city_wikidata_id, country_code)
     select "artistId", 'wikidata', city, "cityId", "countryCode" from ${recordset}
     where "cityId" is not null or "countryCode" is not null
     on conflict (artist_id, source) do update set city = excluded.city,
       city_wikidata_id = excluded.city_wikidata_id, country_code = excluded.country_code`,
    [JSON.stringify(found)],
  );
  await pool.query(
    `update artist_wikidata w set wikipedia_title = f."wikipediaTitle", image_file = f."imageFile"
     from ${recordset} where w.artist_id = f."artistId"`,
    [JSON.stringify(found)],
  );
  // Last, so that an interrupted batch is fetched again.
  await pool.query('update artist_wikidata set fetched_at = now() where artist_id = any($1)', [
    artistIds,
  ]);
}

async function decideFormerCountries(pool: Pool): Promise<{ resolved: number; open: number }> {
  const { rows } = await pool.query<{ id: number; musicbrainz?: Place; wikidata?: Place }>(
    `select a.id,
       jsonb_object_agg(e.source, jsonb_build_object('city', e.city,
         'wikidataId', e.city_wikidata_id, 'countryCode', e.country_code))
         filter (where e.source = 'musicbrainz') -> 'musicbrainz' as musicbrainz,
       jsonb_object_agg(e.source, jsonb_build_object('city', e.city,
         'wikidataId', e.city_wikidata_id, 'countryCode', e.country_code))
         filter (where e.source = 'wikidata') -> 'wikidata' as wikidata
     from artists a left join artist_origin_evidence e on e.artist_id = a.id
     where a.origin_status = 'needs_review' and not a.is_edited
     group by a.id`,
  );
  const decided = rows.flatMap(({ id, musicbrainz, wikidata }) => {
    const result = resolveFormerCountry(musicbrainz ?? undefined, wikidata ?? undefined);
    return result ? [{ id, ...result }] : [];
  });
  await pool.query(
    `update artists a set country_code = d."countryCode", origin_city = d.city, origin_status = 'ok'
     from jsonb_to_recordset($1::jsonb) as d (id bigint, "countryCode" text, city text)
     where a.id = d.id`,
    [JSON.stringify(decided)],
  );
  return { resolved: decided.length, open: rows.length - decided.length };
}
