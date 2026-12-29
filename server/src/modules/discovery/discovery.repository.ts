import type { Queryable } from '../../db/pool.ts';
import { type CandidateQuery, candidates, inGenre, parameters } from './candidates.repository.ts';
import type { CountryScene } from './selection.ts';

export async function findCandidateCountries(
  db: Queryable,
  query: CandidateQuery,
): Promise<string[]> {
  const { rows } = await db.query<{ code: string }>(
    `select a.country_code as code ${candidates(query)} group by a.country_code order by 1`,
    parameters(query),
  );
  return rows.map((row) => row.code);
}

/** Size of the whole scene and of the genre in it, for every country. */
export async function findScenes(db: Queryable, genre: string): Promise<CountryScene[]> {
  const { rows } = await db.query<CountryScene>(
    `select a.country_code as code, count(*) as total,
       count(*) filter (where ${inGenre('$1')}) as "inGenre"
     from artists a where a.status = 'published'
     group by a.country_code`,
    [genre],
  );
  return rows;
}

/** Null stands for the artists without a genre. */
export async function findPrimaryGenres(
  db: Queryable,
  query: CandidateQuery,
): Promise<(number | null)[]> {
  const { rows } = await db.query<{ id: number | null }>(
    `select a.primary_genre_id as id ${candidates(query)} group by a.primary_genre_id order by 1`,
    parameters(query),
  );
  return rows.map((row) => row.id);
}

export async function findCandidateIds(
  db: Queryable,
  query: CandidateQuery,
  primaryGenre?: number | null,
): Promise<number[]> {
  const byGenre = primaryGenre !== undefined;
  const { rows } = await db.query<{ id: number }>(
    `select a.id ${candidates(query)}
       ${byGenre ? 'and a.primary_genre_id is not distinct from $10' : ''}
     order by a.id`,
    byGenre ? [...parameters(query), primaryGenre] : parameters(query),
  );
  return rows.map((row) => row.id);
}
