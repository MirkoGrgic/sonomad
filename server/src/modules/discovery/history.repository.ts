import type { OpenedVia } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';

export type DiscoveredVia = OpenedVia | 'random' | 'similar';

/** Artists that the user has seen. The one seen longest ago comes first. */
export async function findSeen(db: Queryable, userId: number): Promise<number[]> {
  const { rows } = await db.query<{ id: number }>(
    `select artist_id as id from discoveries where user_id = $1
     group by artist_id order by max(id)`,
    [userId],
  );
  return rows.map((row) => row.id);
}

export async function saveDiscovery(
  db: Queryable,
  userId: number,
  artistId: number,
  via: DiscoveredVia,
): Promise<void> {
  await db.query('insert into discoveries (user_id, artist_id, via) values ($1, $2, $3)', [
    userId,
    artistId,
    via,
  ]);
}

export async function deleteDiscoveries(db: Queryable, userId: number): Promise<void> {
  await db.query('delete from discoveries where user_id = $1', [userId]);
}
