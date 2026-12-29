import type { Queryable } from '../../db/pool.ts';

/** The publishing rule: a country, a clear origin and a track with a preview. */
const publishable = `
  a.country_code is not null and a.origin_status in ('ok', 'resolved')
  and exists (select 1 from tracks t where t.artist_id = a.id and t.has_preview)`;

export interface PublishableArtist {
  id: number;
  countryCode: string;
  primaryGenreId: number | null;
}

/** In a random order that stays the same for the same seed. */
export async function findPublishable(db: Queryable, seed: string): Promise<PublishableArtist[]> {
  const { rows } = await db.query<PublishableArtist>(
    `select a.id, a.country_code as "countryCode", a.primary_genre_id as "primaryGenreId"
     from artists a
     where a.status <> 'hidden' and not a.is_edited and ${publishable}
     order by md5(coalesce(a.mbid::text, a.id::text) || $1)`,
    [seed],
  );
  return rows;
}

/**
 * Sets the status that follows from the data. Hidden artists stay hidden. `ids` limits the change
 * to some artists, and `withheld` lists artists over the limit of their country.
 */
export async function updateStatuses(
  db: Queryable,
  { ids, withheld }: { ids: number[] | null; withheld: number[] },
): Promise<void> {
  await db.query(
    `with decided as (
       select a.id, case
         when a.id = any($2::bigint[]) then 'pending'
         when ${publishable} then 'published'
         when a.origin_status = 'needs_review' or exists (
           select 1 from artist_audio_checks c
           where c.artist_id = a.id and c.result = 'ambiguous'
         ) then 'review'
         else 'pending' end as status
       from artists a
       where a.status <> 'hidden'
         and case when $1::bigint[] is null then not a.is_edited else a.id = any($1::bigint[]) end
     )
     update artists a set status = d.status
     from decided d where d.id = a.id and a.status <> d.status`,
    [ids, withheld],
  );
}

export async function setHidden(db: Queryable, id: number, isHidden: boolean): Promise<void> {
  await db.query(
    `update artists set status = case when $2 then 'hidden' else 'pending' end
     where id = $1 and (status = 'hidden') <> $2`,
    [id, isHidden],
  );
}
