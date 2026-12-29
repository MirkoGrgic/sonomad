import type { Queryable } from '../db/pool.ts';
import type { ProviderName } from '../providers/AudioProvider.ts';

export type MatchMethod = 'link' | 'name';
export type MatchResult = 'matched' | 'none' | 'ambiguous';

export interface AudioCandidate {
  id: number;
  mbid: string;
  name: string;
  primaryGenreId: number | null;
  /** Provider IDs from links in MusicBrainz or from an earlier match. */
  links: Partial<Record<ProviderName, string>>;
  /** Has a track with a preview at one of the active providers. */
  playable: boolean;
  /** Earlier attempts in the form "deezer:name". */
  checked: Set<string>;
}

export async function findCountriesToMatch(
  db: Queryable,
  countries: string[] | undefined,
): Promise<string[]> {
  const { rows } = await db.query<{ code: string }>(
    `select country_code as code from artists
     where country_code is not null and ($1::text[] is null or country_code = any($1::text[]))
     group by country_code order by count(*), country_code`,
    [countries ?? null],
  );
  return rows.map((row) => row.code);
}

/** Artists of a country in a random order that stays the same for the same seed. */
export async function findCandidates(
  db: Queryable,
  country: string,
  providers: ProviderName[],
  seed: string,
): Promise<AudioCandidate[]> {
  const { rows } = await db.query<
    Omit<AudioCandidate, 'checked' | 'links'> & {
      checked: string[];
      links: AudioCandidate['links'] | null;
    }
  >(
    `select a.id, a.mbid, a.name, a.primary_genre_id as "primaryGenreId",
       (select jsonb_object_agg(p.provider, p.external_id)
        from artist_providers p where p.artist_id = a.id) as links,
       exists (select 1 from tracks t
         where t.artist_id = a.id and t.has_preview and t.provider = any($2)) as playable,
       array(select c.provider || ':' || c.method
         from artist_audio_checks c where c.artist_id = a.id) as checked
     from artists a
     where a.country_code = $1 and a.mbid is not null and a.status <> 'hidden'
       and a.origin_status <> 'needs_review' and not a.is_edited
       and not exists (select 1 from artist_providers p
         where p.artist_id = a.id and p.match_method = 'admin')
     order by md5(a.mbid::text || $3)`,
    [country, providers, seed],
  );
  return rows.map((row) => ({ ...row, links: row.links ?? {}, checked: new Set(row.checked) }));
}

export interface KnownNames {
  names: Set<string>;
  uniqueNames: Set<string>;
  mainGenreIds: Set<number>;
}

/** Names of the artist, and which of them belong to no other artist in MusicBrainz. */
export async function findKnownNames(db: Queryable, artist: AudioCandidate): Promise<KnownNames> {
  const { rows } = await db.query<{ name: string; is_unique: boolean }>(
    `select own.normalised as name,
       (select count(*) from (
          select distinct other.artist from mb.artist_name other
          where other.normalised = own.normalised limit 2) o) = 1 as is_unique
     from mb.artist a join mb.artist_name own on own.artist = a.id
     where a.gid = $1 and own.normalised <> ''`,
    [artist.mbid],
  );
  const genres = await db.query<{ id: number }>(
    `select distinct coalesce(g.parent_id, g.id) as id
     from artist_genres ag join genres g on g.id = ag.genre_id where ag.artist_id = $1`,
    [artist.id],
  );
  return {
    names: new Set(rows.map((row) => row.name)),
    uniqueNames: new Set(rows.filter((row) => row.is_unique).map((row) => row.name)),
    mainGenreIds: new Set(genres.rows.map((row) => row.id)),
  };
}

export async function findGenreAliases(
  db: Queryable,
): Promise<Map<string, { id: number; mainId: number }>> {
  const { rows } = await db.query<{ alias: string; id: number; main: number }>(
    `select a.alias, g.id, coalesce(g.parent_id, g.id) as main
     from genre_aliases a join genres g on g.id = a.genre_id`,
  );
  return new Map(rows.map((row) => [row.alias, { id: row.id, mainId: row.main }]));
}

export async function saveCheck(
  db: Queryable,
  artistId: number,
  provider: ProviderName,
  method: MatchMethod,
  result: MatchResult,
): Promise<void> {
  await db.query(
    `insert into artist_audio_checks (artist_id, provider, method, result) values ($1, $2, $3, $4)
     on conflict (artist_id, provider, method)
       do update set result = excluded.result, created_at = now()`,
    [artistId, provider, method, result],
  );
}
