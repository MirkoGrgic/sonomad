import type { AdminArtist, AdminArtists, AdminArtistsQuery } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { containing, findPage, type Page } from './list.ts';

export function findArtists(
  db: Queryable,
  { q, country, status, page }: AdminArtistsQuery,
): Promise<Page<AdminArtists['artists'][number]>> {
  return findPage(
    db,
    {
      select: `a.id, a.name, a.image_url as "pictureUrl", a.status,
        (select json_build_object('code', c.code, 'name', c.name)
         from countries c where c.code = a.country_code) as country,
        (select g.name from genres g where g.id = a.primary_genre_id) as genre`,
      table: 'artists a',
      where: `($1 = '%%' or unaccent(a.name) ilike unaccent($1))
          and ($2::text is null or a.country_code = $2)
          and ($3::text is null or a.status = $3)`,
      // Names that start with the text come first. The order of the Unicode standard puts "Šaban"
      // beside "Saban" and ignores case.
      order: `case when $1 <> '%%' then unaccent(a.name) not ilike unaccent(substr($1, 2)) end,
        a.name collate "unicode", a.id`,
    },
    [containing(q), country ?? null, status ?? null],
    page,
  );
}

export async function findArtist(db: Queryable, id: number): Promise<AdminArtist | undefined> {
  const { rows } = await db.query<AdminArtist>(
    `select a.id, a.name, a.type, a.origin_city as city, a.image_url as "pictureUrl", a.status,
       a.country_code is null or a.origin_status = 'needs_review' as "isOriginUnclear",
       case when c.code is not null then json_build_object('code', c.code, 'name', c.name,
         'region', json_build_object('name', r.name, 'color', r.color)) end as country,
       coalesce((select json_agg(json_build_object('id', g.id, 'name', g.name)
           order by ag.weight desc, g.parent_id nulls last, g.name)
         from artist_genres ag join genres g on g.id = ag.genre_id
         where ag.artist_id = a.id), '[]') as genres,
       case when a.description is not null then json_build_object('text', a.description,
         'source', a.description_source, 'url', a.description_url) end as description,
       (select json_build_object('provider', p.provider, 'externalId', p.external_id,
           'url', p.url, 'method', p.match_method)
         from artist_providers p
         where p.artist_id = a.id
           and p.provider = (select t.provider from tracks t where t.artist_id = a.id limit 1)
       ) as profile,
       coalesce((select json_agg(json_build_object('id', t.id, 'externalId', t.external_id,
           'title', t.title, 'provider', t.provider, 'coverUrl', t.cover_url,
           'storeUrl', t.store_url, 'previewUrl', t.preview_url) order by t.position)
         from tracks t where t.artist_id = a.id and t.has_preview), '[]') as tracks,
       coalesce((select json_agg(json_build_object('source', e.source, 'city', e.city,
           'country', case when ec.code is not null
             then json_build_object('code', ec.code, 'name', ec.name) end) order by e.source)
         from artist_origin_evidence e left join countries ec on ec.code = e.country_code
         where e.artist_id = a.id), '[]') as evidence
     from artists a
     left join countries c on c.code = a.country_code
     left join regions r on r.id = c.main_region_id
     where a.id = $1`,
    [id],
  );
  return rows[0];
}

export async function insertArtist(
  db: Queryable,
  { name, countryCode }: { name: string; countryCode: string },
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `insert into artists (name, sort_name, country_code, origin_status, is_edited)
     values ($1, $1, $2, 'resolved', true) returning id`,
    [name, countryCode],
  );
  return rows[0]!.id;
}

/** `undefined` leaves a value as it is. */
export interface ArtistValues {
  name?: string | undefined;
  countryCode?: string | undefined;
  city?: string | null | undefined;
}

/** From now on the import leaves the artist alone. */
export async function markEdited(db: Queryable, id: number): Promise<boolean> {
  const { rowCount } = await db.query('update artists set is_edited = true where id = $1', [id]);
  return rowCount === 1;
}

export async function updateArtist(
  db: Queryable,
  id: number,
  { name, countryCode, city }: ArtistValues,
): Promise<void> {
  await db.query(
    `update artists set
       name = coalesce($2, name), sort_name = coalesce($2, sort_name),
       country_code = coalesce($3, country_code),
       origin_status = case when $3::text is null then origin_status else 'resolved' end,
       origin_city = case when $4 then $5 else origin_city end
     where id = $1`,
    [id, name ?? null, countryCode ?? null, city !== undefined, city ?? null],
  );
}

export async function saveDescription(
  db: Queryable,
  id: number,
  text: string | null,
  source: 'admin' | 'generated',
): Promise<void> {
  await db.query(
    `update artists set description = $2, description_url = null,
       description_source = case when $2::text is null then null else $3 end
     where id = $1`,
    [id, text, source],
  );
}

export interface DescriptionFacts {
  type: 'solo' | 'band' | null;
  city: string | null;
  country: string | null;
  beginYear: number | null;
  source: string | null;
}

export async function findDescriptionFacts(db: Queryable, id: number): Promise<DescriptionFacts> {
  const { rows } = await db.query<DescriptionFacts>(
    `select a.type, a.origin_city as city, c.name as country, a.begin_year as "beginYear",
       a.description_source as source
     from artists a left join countries c on c.code = a.country_code where a.id = $1`,
    [id],
  );
  return rows[0]!;
}

/** The weight of the first genre is greater than of all others together. */
export async function replaceGenres(db: Queryable, id: number, genreIds: number[]): Promise<number> {
  await db.query('delete from artist_genres where artist_id = $1', [id]);
  const { rowCount } = await db.query(
    `insert into artist_genres (artist_id, genre_id, weight, source)
     select $1, g.id, case when i.place = 1 then 1000 else 100 - i.place end, 'admin'
     from unnest($2::bigint[]) with ordinality as i (id, place) join genres g on g.id = i.id`,
    [id, genreIds],
  );
  return rowCount ?? 0;
}

/** Chooses the main genre again: the one with the highest total weight, ties by name. */
export async function refreshPrimaryGenres(
  db: Queryable,
  by: { artistIds: number[] } | { genreId: number },
): Promise<void> {
  const [filter, id] =
    'artistIds' in by
      ? ['a.id = any($1::bigint[])', by.artistIds]
      : ['a.id in (select ag.artist_id from artist_genres ag where ag.genre_id = $1)', by.genreId];
  await db.query(
    `update artists a set primary_genre_id = (
       select main.id from artist_genres ag
       join genres own on own.id = ag.genre_id
       join genres main on main.id = coalesce(own.parent_id, own.id)
       where ag.artist_id = a.id
       group by main.id order by sum(ag.weight) desc, main.name limit 1)
     where ${filter}`,
    [id],
  );
}

/** Only pictures with a licence are kept, because the others came from the old profile. */
export async function clearProviderPicture(db: Queryable, id: number): Promise<void> {
  await db.query(
    `update artists set image_url = null, image_credit = null
     where id = $1 and image_license is null`,
    [id],
  );
}

/** Removes one track and closes the gap. Returns false if the artist does not have it. */
export async function deleteTrack(
  db: Queryable,
  artistId: number,
  trackId: number,
): Promise<boolean> {
  const { rowCount } = await db.query('delete from tracks where artist_id = $1 and id = $2', [
    artistId,
    trackId,
  ]);
  if (!rowCount) return false;
  await db.query('set constraints all deferred');
  await db.query(
    `update tracks t set position = o.place
     from (select id, row_number() over (order by position) as place
           from tracks where artist_id = $1) o
     where t.id = o.id and t.position <> o.place`,
    [artistId],
  );
  return true;
}

/** Remembers the MusicBrainz ID, so that the import does not add the artist again. */
export async function deleteArtist(db: Queryable, id: number): Promise<boolean> {
  await db.query(
    `insert into deleted_items (kind, key)
     select 'artist', mbid::text from artists where id = $1 and mbid is not null
     on conflict do nothing`,
    [id],
  );
  const { rowCount } = await db.query('delete from artists where id = $1', [id]);
  return rowCount === 1;
}

export interface ProfileOwner {
  externalId: string;
  id: number;
  name: string;
}

export async function findOwners(
  db: Queryable,
  provider: ProviderName,
  externalIds: string[],
): Promise<ProfileOwner[]> {
  const { rows } = await db.query<ProfileOwner>(
    `select p.external_id as "externalId", a.id, a.name
     from artist_providers p join artists a on a.id = p.artist_id
     where p.provider = $1 and p.external_id = any($2::text[])`,
    [provider, externalIds],
  );
  return rows;
}

export async function findGenreByAlias(
  db: Queryable,
  alias: string,
): Promise<{ id: number; mainId: number } | undefined> {
  const { rows } = await db.query<{ id: number; mainId: number }>(
    `select g.id, coalesce(g.parent_id, g.id) as "mainId"
     from genre_aliases a join genres g on g.id = a.genre_id where a.alias = $1`,
    [alias],
  );
  return rows[0];
}
