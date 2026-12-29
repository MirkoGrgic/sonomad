import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';

export interface StoredTrack {
  provider: ProviderName;
  externalId: string;
}

export async function findPublishedTrack(
  db: Queryable,
  id: number,
): Promise<StoredTrack | undefined> {
  const { rows } = await db.query<StoredTrack>(
    `select t.provider, t.external_id as "externalId"
     from tracks t join artists a on a.id = t.artist_id
     where t.id = $1 and a.status = 'published'`,
    [id],
  );
  return rows[0];
}

/** Only for providers whose URLs do not expire. */
export async function savePreviewUrl(db: Queryable, id: number, url: string): Promise<void> {
  await db.query(`update tracks set preview_url = $2, preview_checked_at = now() where id = $1`, [
    id,
    url,
  ]);
}
