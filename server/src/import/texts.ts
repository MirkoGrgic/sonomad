import type { Pool } from '../db/pool.ts';
import type { JsonClient } from '../providers/http.ts';
import type { ImportStep } from './context.ts';
import { countryInSentence, generateDescription, openingSentences } from './sentences.ts';
import { fetchArticles, fetchImages } from './wikiPages.ts';
import { chunk, createWikimediaClient } from './wikimedia.ts';

/** Articles whose title does not follow from the name of the country. */
const musicArticles: Record<string, string> = {
  CD: 'Music of the Democratic Republic of the Congo',
  FM: 'Music of the Federated States of Micronesia',
  GE: 'Music of Georgia (country)',
  KN: 'Music of Saint Kitts and Nevis',
  SH: 'Music of Saint Helena',
  VI: 'Music of the Virgin Islands',
  VG: 'Music of the Virgin Islands',
};

const BATCH = 200;

/** Adds descriptions and pictures. Texts of an administrator are never changed. */
export const texts: ImportStep = async ({ pool, config, countries }) => {
  const get = createWikimediaClient(config);
  return {
    countryDescriptions: await describeCountries(pool, get, countries),
    wikipediaDescriptions: await describeArtists(pool, get),
    pictures: await addPictures(pool, get),
    generatedDescriptions: await generateDescriptions(pool),
  };
};

async function describeCountries(
  pool: Pool,
  get: JsonClient,
  countries: string[] | undefined,
): Promise<number> {
  const { rows } = await pool.query<{ code: string; name: string }>(
    `select code, name from countries
     where description is null and description_source is null
       and ($1::text[] is null or code = any($1::text[]))`,
    [countries ?? null],
  );
  const titles = new Map(
    rows.map(({ code, name }) => [
      code,
      musicArticles[code] ?? `Music of ${countryInSentence(name)}`,
    ]),
  );
  const articles = await fetchArticles(get, [...titles.values()]);
  const found = [...titles].flatMap(([code, title]) => {
    const article = articles.get(title);
    const description = article && openingSentences(article.text);
    return description ? [{ code, description, url: article.url }] : [];
  });
  const { rowCount } = await pool.query(
    `update countries c set description = d.description, description_url = d.url,
       description_source = 'wikipedia'
     from jsonb_to_recordset($1::jsonb) as d (code text, description text, url text)
     where c.code = d.code`,
    [JSON.stringify(found)],
  );
  return rowCount ?? 0;
}

async function describeArtists(pool: Pool, get: JsonClient): Promise<number> {
  const { rows } = await pool.query<{ id: number; title: string }>(
    `select a.id, w.wikipedia_title as title
     from artists a join artist_wikidata w on w.artist_id = a.id
     where w.wikipedia_title is not null and not a.is_edited
       and coalesce(a.description_source, 'generated') = 'generated'
       and exists (select 1 from tracks t where t.artist_id = a.id and t.has_preview)`,
  );
  let count = 0;
  for (const batch of chunk(rows, BATCH)) {
    const articles = await fetchArticles(
      get,
      batch.map((row) => row.title),
    );
    const found = batch.flatMap(({ id, title }) => {
      const article = articles.get(title);
      const description = article && openingSentences(article.text);
      return description ? [{ id, description, url: article.url }] : [];
    });
    await pool.query(
      `update artists a set description = d.description, description_url = d.url,
         description_source = 'wikipedia'
       from jsonb_to_recordset($1::jsonb) as d (id bigint, description text, url text)
       where a.id = d.id`,
      [JSON.stringify(found)],
    );
    count += found.length;
  }
  return count;
}

async function addPictures(pool: Pool, get: JsonClient): Promise<number> {
  const { rows } = await pool.query<{ id: number; file: string }>(
    `select a.id, w.image_file as file
     from artists a join artist_wikidata w on w.artist_id = a.id
     where w.image_file is not null and a.image_license is null and not a.is_edited
       and exists (select 1 from tracks t where t.artist_id = a.id and t.has_preview)`,
  );
  let count = 0;
  for (const batch of chunk(rows, BATCH)) {
    const images = await fetchImages(
      get,
      batch.map((row) => row.file),
    );
    const found = batch.flatMap(({ id, file }) => {
      const image = images.get(file);
      return image ? [{ id, ...image }] : [];
    });
    await pool.query(
      `update artists a set image_url = i.url, image_page_url = i."pageUrl",
         image_credit = i.credit, image_license = i.license
       from jsonb_to_recordset($1::jsonb)
         as i (id bigint, url text, "pageUrl" text, credit text, license text)
       where a.id = i.id`,
      [JSON.stringify(found)],
    );
    count += found.length;
  }
  return count;
}

async function generateDescriptions(pool: Pool): Promise<number> {
  const { rows } = await pool.query<{
    id: number;
    type: 'solo' | 'band' | null;
    city: string | null;
    country: string;
    beginYear: number | null;
  }>(
    `select a.id, a.type, a.origin_city as city, c.name as country, a.begin_year as "beginYear"
     from artists a join countries c on c.code = a.country_code
     where coalesce(a.description_source, 'generated') = 'generated' and not a.is_edited`,
  );
  const found = rows.flatMap((row) => {
    const description = generateDescription(row);
    return description ? [{ id: row.id, description }] : [];
  });
  await pool.query(
    `update artists a set description = d.description, description_source = 'generated'
     from jsonb_to_recordset($1::jsonb) as d (id bigint, description text)
     where a.id = d.id and a.description is distinct from d.description`,
    [JSON.stringify(found)],
  );
  return found.length;
}
