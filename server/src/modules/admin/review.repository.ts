import type { ReviewCounts, ReviewKind } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';

/** Artists that wait for a decision. Hidden artists are already decided. */
const waiting: Record<ReviewKind, string> = {
  former: `from artists a where a.origin_status = 'needs_review' and a.status <> 'hidden'`,
  // `resolved` means that an administrator has seen the difference.
  differs: `from artists a join artist_origin_evidence w
      on w.artist_id = a.id and w.source = 'wikidata' and w.country_code <> a.country_code
    where a.origin_status = 'ok' and a.status <> 'hidden' and not a.is_edited`,
  audio: `from artists a
    where a.origin_status <> 'needs_review' and a.country_code is not null
      and a.status <> 'hidden' and not a.is_edited
      and exists (select 1 from artist_audio_checks c
        where c.artist_id = a.id and c.result = 'ambiguous')
      and not exists (select 1 from tracks t where t.artist_id = a.id and t.has_preview)`,
};

/** The easiest or most useful decisions come first. Never by popularity. */
const order: Record<ReviewKind, string> = {
  // Artists for whom both sources name the same country.
  former: `(select count(distinct e.country_code) = 1 and count(e.country_code) = 2
    from artist_origin_evidence e where e.artist_id = a.id) desc, a.id`,
  // Artists that visitors can already meet.
  differs: `(a.status = 'published') desc, a.id`,
  // Countries with the fewest published artists.
  audio: `(select count(*) from artists o
    where o.country_code = a.country_code and o.status = 'published'), a.country_code, a.id`,
};

export async function countWaiting(db: Queryable): Promise<ReviewCounts> {
  const { rows } = await db.query<ReviewCounts>(
    `select (select count(*) ${waiting.former}) as former,
       (select count(*) ${waiting.differs}) as differs,
       (select count(*) ${waiting.audio}) as audio`,
  );
  return rows[0]!;
}

export async function findNext(
  db: Queryable,
  kind: ReviewKind,
  skip: number[],
): Promise<number | undefined> {
  const { rows } = await db.query<{ id: number }>(
    `select a.id ${waiting[kind]} and a.id <> all($1::bigint[]) order by ${order[kind]} limit 1`,
    [skip],
  );
  return rows[0]?.id;
}
