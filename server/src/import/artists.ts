import type pg from 'pg';
import type { ImportStep } from './context.ts';
import { divideQuota, MAX_CANDIDATES_PER_COUNTRY } from './quotas.ts';

/**
 * Copies artists from MusicBrainz with their aliases, genres, city and links. Artists from former
 * countries stay without a country until the step `origin`.
 */
export const artists: ImportStep = async ({ pool, config, countries, log }) => {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const candidates = await selectCandidates(client, countries, config.IMPORT_SEED);
    log(`${candidates} candidates`);

    const saved = await client.query(saveArtistsSql);
    await client.query(
      `create temp table own on commit drop as
       select a.id, c.artist
       from candidate c
       join artists a on a.mbid = c.gid and not a.is_edited
       where c.chosen;
       create unique index on own (artist);
       analyze own;`,
    );
    for (const sql of [aliasesSql, oldGenresSql, genresSql, primaryGenreSql, evidenceSql, wikidataSql, linksSql]) {
      await client.query(sql);
    }
    await client.query('commit');
    return { candidates, saved: saved.rowCount ?? 0 };
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
};

/** Fills the temporary table `candidate` and returns the number of chosen artists. */
async function selectCandidates(
  client: pg.PoolClient,
  countries: string[] | undefined,
  seed: string,
): Promise<number> {
  // `pool` is the country whose limit applies. For a former country it is today's country of the
  // city, if MusicBrainz knows it.
  await client.query(
    `create temp table candidate on commit drop as
     select a.id as artist, a.gid, a.name, a.sort_name, a.begin_year, a.type,
       ac.former,
       case when not ac.former then ac.code end as country_code,
       case when ac.former then coalesce(bc.code, ac.code) else ac.code end as pool,
       case
         when bc.code is not null and not bc.is_country and (ac.former or bc.code = ac.code)
           then b.name
         when not ac.is_country then ar.name
       end as city,
       md5(a.gid::text || $2) as sort_key,
       null::bigint as main_genre,
       false as chosen
     from mb.artist a
     join mb.area_country ac on ac.area = a.area
     join mb.area ar on ar.id = a.area
     left join mb.area_country bc on bc.area = a.begin_area and not bc.former
     left join mb.area b on b.id = a.begin_area
     -- Names in square brackets are special entries such as [unknown].
     where a.name not like '[%'
       and not exists (select 1 from deleted_items d where d.kind = 'artist' and d.key = a.gid::text)
       and ($1::text[] is null
         or case when ac.former then bc.code else ac.code end = any($1::text[]))`,
    [countries ?? null, seed],
  );
  await client.query('create unique index on candidate (artist); analyze candidate;');
  await client.query(
    `with weights as (
       select c.artist, coalesce(g.parent_id, g.id) as main, sum(t.count) as weight
       from candidate c
       join mb.artist_tag t on t.artist = c.artist and t.count > 0
       join mb.tag on tag.id = t.tag
       join genre_aliases ga on ga.alias = tag.normalised
       join genres g on g.id = ga.genre_id
       group by c.artist, main
     ),
     best as (
       select distinct on (w.artist) w.artist, w.main
       from weights w join genres g on g.id = w.main
       order by w.artist, w.weight desc, g.name
     )
     update candidate c set main_genre = best.main from best where best.artist = c.artist`,
  );

  const { rows } = await client.query<{ pool: string; main_genre: number | null; size: number }>(
    'select pool, main_genre, count(*) as size from candidate group by pool, main_genre',
  );
  const quotas = [...Map.groupBy(rows, (row) => row.pool)].flatMap(([pool, groups]) => {
    const sizes = new Map(groups.map((group) => [group.main_genre, group.size]));
    return [...divideQuota(sizes, MAX_CANDIDATES_PER_COUNTRY)].map(([main, quota]) => ({
      pool,
      main,
      quota,
    }));
  });
  const { rowCount } = await client.query(
    `with ranked as (
       select artist, pool, main_genre,
         row_number() over (partition by pool, main_genre order by sort_key) as place
       from candidate
     )
     update candidate c set chosen = true
     from ranked r
     join jsonb_to_recordset($1::jsonb) as q (pool text, main bigint, quota int)
       on q.pool = r.pool and q.main is not distinct from r.main_genre and r.place <= q.quota
     where c.artist = r.artist`,
    [JSON.stringify(quotas)],
  );
  return rowCount ?? 0;
}

const saveArtistsSql = `
  insert into artists as a
    (mbid, name, sort_name, type, country_code, origin_city, origin_status, begin_year)
  select c.gid, c.name, c.sort_name,
    case t.name when 'Person' then 'solo'
      when 'Group' then 'band' when 'Orchestra' then 'band' when 'Choir' then 'band' end,
    c.country_code, c.city, case when c.former then 'needs_review' else 'ok' end, c.begin_year
  from candidate c
  left join mb.artist_type t on t.id = c.type
  where c.chosen
  on conflict (mbid) do update set
    name = excluded.name, sort_name = excluded.sort_name, type = excluded.type,
    begin_year = excluded.begin_year,
    -- The origin of an artist from a former country was already decided by the step origin.
    country_code = coalesce(excluded.country_code, a.country_code),
    origin_city = coalesce(excluded.origin_city, a.origin_city),
    origin_status = case when excluded.country_code is null then a.origin_status else 'ok' end
  where not a.is_edited and a.origin_status <> 'resolved'`;

const aliasesSql = `
  insert into artist_aliases (artist_id, name, normalised)
  select distinct on (o.id, al.normalised) o.id, al.name, al.normalised
  from own o
  join mb.artist_alias al on al.artist = o.artist
  where al.normalised <> ''
  order by o.id, al.normalised, al.name
  on conflict do nothing`;

/** A tag that an administrator mapped to another genre must not leave the old one behind. */
const oldGenresSql = `
  delete from artist_genres ag using own o
  where ag.artist_id = o.id and ag.source = 'musicbrainz' and not exists (
    select 1 from mb.artist_tag t
    join mb.tag on tag.id = t.tag
    join genre_aliases ga on ga.alias = tag.normalised
    where t.artist = o.artist and t.count > 0 and ga.genre_id = ag.genre_id)`;

const genresSql = `
  insert into artist_genres as ag (artist_id, genre_id, weight, source)
  select o.id, ga.genre_id, sum(t.count), 'musicbrainz'
  from own o
  join mb.artist_tag t on t.artist = o.artist and t.count > 0
  join mb.tag on tag.id = t.tag
  join genre_aliases ga on ga.alias = tag.normalised
  group by o.id, ga.genre_id
  on conflict (artist_id, genre_id) do update set weight = excluded.weight
  where ag.source = 'musicbrainz'`;

/** The main genre with the highest total weight. Ties are decided by name. */
const primaryGenreSql = `
  update artists a set primary_genre_id = c.main_genre
  from own o join candidate c on c.artist = o.artist
  where a.id = o.id and c.main_genre is not null
    and a.primary_genre_id is distinct from c.main_genre`;

const evidenceSql = `
  insert into artist_origin_evidence (artist_id, source, city, city_wikidata_id, country_code)
  select o.id, 'musicbrainz', b.name, min(w.entity_id), min(bc.code)
  from own o
  join mb.artist a on a.id = o.artist
  join mb.area b on b.id = a.begin_area
  left join mb.area_country bc on bc.area = b.id
  left join mb.area_wikidata w on w.area = b.id
  where bc.is_country is not true
    and (bc.former is null or not bc.former)
  group by o.id, b.name
  on conflict (artist_id, source) do update set city = excluded.city,
    city_wikidata_id = excluded.city_wikidata_id, country_code = excluded.country_code`;

const wikidataSql = `
  insert into artist_wikidata (artist_id, entity_id)
  select o.id, min(l.external_id)
  from own o
  join mb.artist_link l on l.artist = o.artist and l.kind = 'wikidata'
  group by o.id
  having count(*) = 1
  on conflict (artist_id) do nothing`;

/** The oldest profile, if MusicBrainz knows several at one provider. */
const linksSql = `
  insert into artist_providers (artist_id, provider, external_id, match_method)
  select distinct on (o.id, l.kind) o.id, l.kind, l.external_id, 'link'
  from own o
  join mb.artist_link l on l.artist = o.artist and l.kind in ('deezer', 'itunes')
  order by o.id, l.kind, l.external_id::bigint
  on conflict do nothing`;
