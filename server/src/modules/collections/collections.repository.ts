import type { Collection, CollectionDetails } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { isPlayable } from '../discovery/candidates.repository.ts';

/** The saved artists that can be opened at the moment. The providers are $2. */
const saved = (providers: ProviderName[]) => `
  from collection_artists ca
  join artists a on a.id = ca.artist_id
  where ca.collection_id = c.id and a.status = 'published' and ${isPlayable(providers, '$2')}`;

/** The picture of the artist, otherwise the cover of the first track. */
const picture = `coalesce(a.image_url, (
  select t.cover_url from tracks t
  where t.artist_id = a.id and t.has_preview and t.cover_url is not null
    and t.provider = any($2::text[])
  order by t.position limit 1))`;

const newestFirst = 'ca.added_at desc, ca.artist_id desc';

export async function insertFavourites(db: Queryable, userId: number): Promise<void> {
  await db.query(
    `insert into collections (user_id, name, is_favourites) values ($1, 'Favourites', true)`,
    [userId],
  );
}

export async function findCollections(
  db: Queryable,
  userId: number,
  providers: ProviderName[],
): Promise<Collection[]> {
  // JSON keeps the IDs in the array as numbers.
  const { rows } = await db.query<Collection>(
    `select c.id, c.name, c.is_favourites as "isFavourites",
       to_json(array(select a.id ${saved(providers)} order by ${newestFirst})) as "artistIds",
       array(
         select p.url from (
           select ${picture} as url, ca.added_at, ca.artist_id ${saved(providers)}
         ) p where p.url is not null order by p.added_at desc, p.artist_id desc limit 4
       ) as covers
     from collections c where c.user_id = $1
     order by c.is_favourites desc, c.name collate "unicode", c.id`,
    [userId, providers],
  );
  return rows;
}

export async function findCollection(
  db: Queryable,
  id: number,
  userId: number,
): Promise<Omit<CollectionDetails, 'artists'> | undefined> {
  const { rows } = await db.query<Omit<CollectionDetails, 'artists'>>(
    `select id, name, is_favourites as "isFavourites" from collections
     where id = $1 and user_id = $2`,
    [id, userId],
  );
  return rows[0];
}

export async function findCollectionArtists(
  db: Queryable,
  id: number,
  providers: ProviderName[],
): Promise<CollectionDetails['artists']> {
  const { rows } = await db.query<CollectionDetails['artists'][number]>(
    `select a.id, a.name, ${picture} as "pictureUrl",
       (select json_build_object('code', co.code, 'name', co.name)
        from countries co where co.code = a.country_code) as country
     from collections c, lateral (select ca.added_at, ca.artist_id, a.* ${saved(providers)}) a
     where c.id = $1
     order by a.added_at desc, a.artist_id desc`,
    [id, providers],
  );
  return rows;
}

export async function insertCollection(
  db: Queryable,
  userId: number,
  name: string,
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    'insert into collections (user_id, name) values ($1, $2) returning id',
    [userId, name],
  );
  return rows[0]!.id;
}

export async function renameCollection(db: Queryable, id: number, name: string): Promise<void> {
  await db.query('update collections set name = $2 where id = $1 and not is_favourites', [
    id,
    name,
  ]);
}

export async function deleteCollection(db: Queryable, id: number): Promise<void> {
  await db.query('delete from collections where id = $1 and not is_favourites', [id]);
}

/** Returns false if the artist is not published. An artist that is already there stays in place. */
export async function addArtist(db: Queryable, id: number, artistId: number): Promise<boolean> {
  const { rowCount } = await db.query(
    `insert into collection_artists (collection_id, artist_id)
     select $1, a.id from artists a where a.id = $2 and a.status = 'published'
     on conflict (collection_id, artist_id) do update set added_at = collection_artists.added_at`,
    [id, artistId],
  );
  return rowCount === 1;
}

export async function removeArtist(db: Queryable, id: number, artistId: number): Promise<void> {
  await db.query('delete from collection_artists where collection_id = $1 and artist_id = $2', [
    id,
    artistId,
  ]);
}
