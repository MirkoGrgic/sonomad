import type { ListenStart } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';

/** Returns undefined if the track does not belong to a published artist. */
export async function insertListen(
  db: Queryable,
  userId: number,
  { trackId, via }: ListenStart,
): Promise<number | undefined> {
  const { rows } = await db.query<{ id: number }>(
    `insert into listens (user_id, track_id, artist_id, country_code, via)
     select $1, t.id, a.id, a.country_code, $3
     from tracks t join artists a on a.id = t.artist_id
     where t.id = $2 and a.status = 'published'
     returning id`,
    [userId, trackId, via],
  );
  return rows[0]?.id;
}

/** Returns the country, or undefined if the listen is not open or too short or too old. */
export async function completeListen(
  db: Queryable,
  userId: number,
  id: number,
): Promise<string | undefined> {
  const { rows } = await db.query<{ countryCode: string }>(
    `update listens set completed_at = now()
     where id = $1 and user_id = $2 and completed_at is null
       and now() - started_at between interval '10 seconds' and interval '10 minutes'
     returning country_code as "countryCode"`,
    [id, userId],
  );
  return rows[0]?.countryCode;
}

/** Returns false if the user already has the stamp. */
export async function insertStamp(
  db: Queryable,
  userId: number,
  countryCode: string,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `insert into passport_stamps (user_id, country_code) values ($1, $2)
     on conflict do nothing`,
    [userId, countryCode],
  );
  return rowCount === 1;
}
