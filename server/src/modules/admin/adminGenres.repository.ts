import type { AdminGenre, AdminGenres, AdminGenresQuery, GenreChange } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import { containing, findPage, type Page } from './list.ts';

type GenreRow = AdminGenres['genres'][number];

/** A main genre also counts the artists of its subgenres. */
const columns = `g.id, g.name,
  (select json_build_object('id', p.id, 'name', p.name) from genres p where p.id = g.parent_id)
    as parent,
  (select json_build_object('id', r.id, 'name', r.name) from regions r where r.id = g.home_region_id)
    as "homeRegion",
  (select count(distinct ag.artist_id) from genres s join artist_genres ag on ag.genre_id = s.id
   where s.id = g.id or s.parent_id = g.id) as "artistCount"`;

export function findGenres(
  db: Queryable,
  { q, main, page }: AdminGenresQuery,
): Promise<Page<GenreRow>> {
  return findPage(
    db,
    {
      select: columns,
      table: 'genres g',
      where: `($1 = '%%' or unaccent(g.name) ilike unaccent($1))
          and ($2::bigint is null or $2 in (g.id, g.parent_id))`,
      // Main genres first.
      order: '(g.parent_id is not null), g.name collate "unicode", g.id',
    },
    [containing(q), main ?? null],
    page,
  );
}

export async function findMainGenres(db: Queryable): Promise<AdminGenres['mainGenres']> {
  const { rows } = await db.query<{ id: number; name: string }>(
    'select id, name from genres where parent_id is null order by name',
  );
  return rows;
}

export async function findGenre(db: Queryable, id: number): Promise<AdminGenre | undefined> {
  const { rows } = await db.query<AdminGenre>(
    `select ${columns},
       array(select a.alias from genre_aliases a where a.genre_id = g.id order by a.alias) as aliases,
       (select count(*) from genres s where s.parent_id = g.id) as "subgenreCount"
     from genres g where g.id = $1`,
    [id],
  );
  return rows[0];
}

export async function insertGenre(
  db: Queryable,
  genre: { slug: string; name: string; parentId: number },
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    'insert into genres (slug, name, parent_id) values ($1, $2, $3) returning id',
    [genre.slug, genre.name, genre.parentId],
  );
  return rows[0]!.id;
}

export async function updateGenre(
  db: Queryable,
  id: number,
  { name, parentId, homeRegionId }: GenreChange,
): Promise<void> {
  await db.query(
    `update genres set name = coalesce($2, name),
       parent_id = case when $3 then $4 else parent_id end,
       home_region_id = case when $5 then $6 else home_region_id end
     where id = $1`,
    [
      id,
      name ?? null,
      parentId !== undefined,
      parentId ?? null,
      homeRegionId !== undefined,
      homeRegionId ?? null,
    ],
  );
}

/**
 * The genre is remembered with its aliases, so that the import does not add them again. Returns
 * the artists that had it.
 */
export async function deleteGenre(db: Queryable, id: number): Promise<number[]> {
  await db.query(
    `insert into deleted_items (kind, key)
     select 'genre', slug from genres where id = $1
     union all select 'genre_alias', alias from genre_aliases where genre_id = $1
     on conflict do nothing`,
    [id],
  );
  const { rows } = await db.query<{ id: number }>(
    'select artist_id as id from artist_genres where genre_id = $1',
    [id],
  );
  await db.query('delete from genres where id = $1', [id]);
  return rows.map((row) => row.id);
}

/** Returns the name of the genre that already has the alias. */
export async function findAliasOwner(db: Queryable, alias: string): Promise<string | undefined> {
  const { rows } = await db.query<{ name: string }>(
    `select g.name from genre_aliases a join genres g on g.id = a.genre_id where a.alias = $1`,
    [alias],
  );
  return rows[0]?.name;
}

export async function insertAlias(db: Queryable, genreId: number, alias: string): Promise<void> {
  await db.query('insert into genre_aliases (alias, genre_id) values ($1, $2)', [alias, genreId]);
  await db.query(`delete from deleted_items where kind = 'genre_alias' and key = $1`, [alias]);
}

export async function deleteAlias(db: Queryable, genreId: number, alias: string): Promise<boolean> {
  const { rowCount } = await db.query(
    'delete from genre_aliases where genre_id = $1 and alias = $2',
    [genreId, alias],
  );
  if (!rowCount) return false;
  await db.query(
    `insert into deleted_items (kind, key) values ('genre_alias', $1) on conflict do nothing`,
    [alias],
  );
  return true;
}
