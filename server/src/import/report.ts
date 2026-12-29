import type { Pool } from '../db/pool.ts';
import { countWaiting } from '../modules/admin/review.repository.ts';
import type { ImportStep } from './context.ts';
import { type Place, resolveFormerCountry } from './originRules.ts';
import { MAX_PUBLISHED_PER_COUNTRY } from './quotas.ts';

/** Prints the numbers to review after an import. */
export const report: ImportStep = async ({ pool, countries }) => {
  const table = async (title: string, sql: string, values: unknown[] = []) => {
    const { rows } = await pool.query<Record<string, unknown>>(sql, values);
    console.log(`\n${title}`);
    if (rows.length > 0) console.table(rows);
    else console.log('none');
  };

  await table(
    'Published artists per region',
    `select r.name as region, count(a.id) as artists, count(distinct a.country_code) as countries
     from regions r
     left join countries c on c.main_region_id = r.id
     left join artists a on a.country_code = c.code and a.status = 'published'
     where r.kind = 'main' group by r.name order by r.name`,
  );
  await table(
    'Artists per country',
    `select c.name as country,
       count(*) filter (where a.status = 'published') as published,
       count(*) filter (where a.status = 'review') as review,
       count(*) filter (where a.status = 'pending') as pending
     from countries c join artists a on a.country_code = c.code
     group by c.name order by published desc, c.name`,
  );
  await table(
    'Countries without a published artist',
    `select coalesce(string_agg(c.name, ', ' order by c.name), 'none') as countries
     from countries c
     where ($1::text[] is null or c.code = any($1::text[]))
       and not exists (
         select 1 from artists a where a.country_code = c.code and a.status = 'published')`,
    [countries ?? null],
  );
  await table(
    'Share of published artists, in percent',
    `select count(*) as published,
       round(100.0 * count(primary_genre_id) / nullif(count(*), 0), 1) as genre,
       round(100.0 * count(*) filter (where description_source = 'wikipedia')
         / nullif(count(*), 0), 1) as wikipedia,
       round(100.0 * count(*) filter (where description is not null)
         / nullif(count(*), 0), 1) as any_description,
       round(100.0 * count(image_url) / nullif(count(*), 0), 1) as picture
     from artists where status = 'published'`,
  );
  await table(
    'Provider and method of published artists',
    `select t.provider, p.match_method as method, count(distinct a.id) as artists,
       count(*) as tracks
     from artists a
     join tracks t on t.artist_id = a.id
     join artist_providers p on p.artist_id = a.id and p.provider = t.provider
     where a.status = 'published' group by 1, 2 order by 1, 2`,
  );
  await table(
    'City according to both sources',
    `select count(*) as compared,
       round(100.0 * count(*) filter (where m.city_wikidata_id = w.city_wikidata_id)
         / nullif(count(*), 0), 1) as same_percent
     from artist_origin_evidence m
     join artist_origin_evidence w on w.artist_id = m.artist_id and w.source = 'wikidata'
     where m.source = 'musicbrainz'
       and m.city_wikidata_id is not null and w.city_wikidata_id is not null`,
  );
  await table(
    'Main genres of published artists',
    `select coalesce(g.name, 'No genre') as genre, count(*) as artists,
       round(100.0 * count(*) / sum(count(*)) over (), 1) as percent
     from artists a left join genres g on g.id = a.primary_genre_id
     where a.status = 'published' group by g.name order by artists desc`,
  );
  await table(
    'Tracks of published artists',
    `select round(avg(tracks), 1) as average, count(*) filter (where tracks = 10) as with_10,
       count(*) filter (where tracks < 5) as fewer_than_5, count(*) filter (where tracks = 1) as only_1
     from (select count(*) as tracks from artists a join tracks t on t.artist_id = a.id
       where a.status = 'published' group by a.id) t`,
  );
  console.log('\nWaiting for a review');
  console.table([await countWaiting(pool)]);

  const broken = await findBrokenRules(pool);
  console.log('\nArtists that break a rule of the catalogue');
  console.table(broken);
  return { brokenRules: Object.values(broken).filter((count) => count > 0).length };
};

/** Counts the artists that break each rule of the catalogue. All must be 0. */
export async function findBrokenRules(pool: Pool): Promise<Record<string, number>> {
  const { rows } = await pool.query<Record<string, number>>(
    `select
       count(*) filter (where t.playable is null) as "published without a preview",
       count(*) filter (where t.saved > 10) as "more than 10 tracks",
       count(*) filter (where a.country_code is null or a.origin_status = 'needs_review')
         as "published without a decided country",
       count(*) filter (where o.source_code is not null) as "in a country that belongs to another"
     from artists a
     left join lateral (select count(*) as saved, nullif(count(*) filter (where has_preview), 0)
       as playable from tracks where artist_id = a.id) t on true
     left join country_overrides o on o.source_code = a.country_code
     where a.status = 'published'`,
  );
  const { rows: limits } = await pool.query<{ over: number }>(
    `select count(*) as over from (
       select 1 from artists where status = 'published' and not is_edited
       group by country_code having count(*) > $1) c`,
    [MAX_PUBLISHED_PER_COUNTRY],
  );
  return {
    ...rows[0]!,
    'countries over the limit': limits[0]!.over,
    'former country without agreement': await countUnprovenOrigins(pool),
  };
}

/** Published artists from former countries whose city is not the same in both sources. */
async function countUnprovenOrigins(pool: Pool): Promise<number> {
  const { rows } = await pool.query<{ id: number; musicbrainz: Place | null; wikidata: Place | null }>(
    `select a.id, ${place('m')} as musicbrainz, ${place('w')} as wikidata
     from artists a
     join mb.artist source on source.gid = a.mbid
     join mb.area_country c on c.area = source.area and c.former
     left join artist_origin_evidence m on m.artist_id = a.id and m.source = 'musicbrainz'
     left join artist_origin_evidence w on w.artist_id = a.id and w.source = 'wikidata'
     where a.status = 'published' and a.origin_status = 'ok' and not a.is_edited`,
  );
  return rows.filter(
    ({ musicbrainz, wikidata }) =>
      !resolveFormerCountry(musicbrainz ?? undefined, wikidata ?? undefined),
  ).length;
}

const place = (alias: string) => `case when ${alias}.artist_id is not null then
  jsonb_build_object('city', ${alias}.city, 'wikidataId', ${alias}.city_wikidata_id,
    'countryCode', ${alias}.country_code) end`;
