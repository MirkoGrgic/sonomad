import type { Queryable } from '../../db/pool.ts';
import type { ProviderArtist, ProviderName } from '../../providers/AudioProvider.ts';

/**
 * Stores the profile of an artist and replaces the tracks. Returns false if another artist already
 * uses this profile, because then one of the two matches is wrong. Needs a transaction.
 */
export async function saveProfile(
  db: Queryable,
  artistId: number,
  provider: ProviderName,
  method: 'link' | 'name' | 'admin',
  found: ProviderArtist,
  genre: { id: number; mainId: number } | undefined,
): Promise<boolean> {
  const owner = await db.query(
    `select 1 from artist_providers
     where provider = $1 and external_id = $2 and artist_id <> $3`,
    [provider, found.externalId, artistId],
  );
  if (owner.rowCount) return false;

  await db.query(
    `insert into artist_providers as p (artist_id, provider, external_id, match_method, url)
     values ($1, $2, $3, $4, $5)
     on conflict (artist_id, provider) do update set
       external_id = excluded.external_id, url = excluded.url,
       -- A profile that was once found by name is later read by its ID.
       match_method = case
         when p.external_id = excluded.external_id and excluded.match_method <> 'admin'
         then p.match_method else excluded.match_method end`,
    [artistId, provider, found.externalId, method, found.url],
  );
  await db.query('delete from tracks where artist_id = $1', [artistId]);
  await db.query(
    `insert into tracks (artist_id, provider, external_id, title, cover_url, store_url,
       has_preview, preview_url, preview_checked_at, position)
     select $1, $2, t."externalId", t.title, t."coverUrl", t."storeUrl", true, t."previewUrl",
       now(), t.position
     from jsonb_to_recordset($3::jsonb) as t ("externalId" text, title text, "coverUrl" text,
       "storeUrl" text, "previewUrl" text, position int)`,
    [
      artistId,
      provider,
      JSON.stringify(found.tracks.map((track, index) => ({ ...track, position: index + 1 }))),
    ],
  );
  if (found.pictureUrl) {
    // A picture from Commons has a licence and stays.
    await db.query(
      `update artists set image_url = $2, image_credit = 'Deezer'
       where id = $1 and image_license is null`,
      [artistId, found.pictureUrl],
    );
  }
  if (genre) {
    const updated = await db.query(
      'update artists set primary_genre_id = $2 where id = $1 and primary_genre_id is null',
      [artistId, genre.mainId],
    );
    if (updated.rowCount) {
      await db.query(
        `insert into artist_genres (artist_id, genre_id, weight, source)
         values ($1, $2, 1, $3) on conflict do nothing`,
        [artistId, genre.id, provider],
      );
    }
  }
  return true;
}
