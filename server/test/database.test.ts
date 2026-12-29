import { afterAll, beforeAll, describe, expect, inject, test } from 'vitest';
import { loadGeography } from '../src/db/geographyData.ts';
import { migrate } from '../src/db/migrate.ts';
import { createPool } from '../src/db/pool.ts';
import { seedGeography } from '../src/db/seed.ts';
import { withTransaction } from '../src/db/transaction.ts';

const pool = createPool(inject('databaseUrl'));
afterAll(() => pool.end());

const CHECK_VIOLATION = '23514';
const FOREIGN_KEY_VIOLATION = '23503';
const UNIQUE_VIOLATION = '23505';

async function count(table: string): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(`select count(*) from ${table}`);
  return rows[0]!.count;
}

test('migrations can be reverted and applied again', async () => {
  const down = await migrate(inject('databaseUrl'), { direction: 'down', count: 100 });
  const { rows } = await pool.query(
    `select table_name from information_schema.tables
     where table_schema = 'public' and table_name <> 'migrations'`,
  );
  expect(rows).toEqual([]);
  const up = await migrate(inject('databaseUrl'), { direction: 'up' });
  expect(up).toEqual(down.toReversed());
});

describe('with seeded geography', () => {
  beforeAll(async () => {
    await pool.query('truncate regions, countries cascade');
    await seedGeography(pool, loadGeography());
  });

  test('stores all regions, countries and overrides', async () => {
    expect(await count('regions')).toBe(22);
    expect(await count('countries')).toBe(242);
    expect(await count('country_overrides')).toBe(2);
    const links = loadGeography()
      .regions.filter((region) => region.kind === 'extra')
      .flatMap((region) => region.countries);
    expect(await count('country_regions')).toBe(links.length);
  });

  test('a second run adds nothing and keeps the edits of an administrator', async () => {
    await pool.query(`update regions set name = 'Edited' where slug = 'nordics'`);
    await pool.query(`delete from country_regions where country_code = 'HR'`);

    const result = await seedGeography(pool, loadGeography());

    expect(result).toEqual({ regions: 0, countries: 0, overrides: 0 });
    const { rows } = await pool.query(`select name from regions where slug = 'nordics'`);
    expect(rows).toEqual([{ name: 'Edited' }]);
    expect(await count(`country_regions where country_code = 'HR'`)).toBe(0);
  });

  test('an extra region cannot be the main region of a country', async () => {
    await expect(
      pool.query(
        `update countries set main_region_id = (select id from regions where slug = 'sahel')
         where code = 'ML'`,
      ),
    ).rejects.toMatchObject({ code: FOREIGN_KEY_VIOLATION });
  });

  test('genres have only two levels', async () => {
    const insert = (slug: string, parentId: number | null) =>
      pool
        .query<{ id: number }>(
          'insert into genres (slug, name, parent_id) values ($1, $1, $2) returning id',
          [slug, parentId],
        )
        .then(({ rows }) => rows[0]!.id);
    const main = await insert('main', null);
    const sub = await insert('sub', main);

    await expect(insert('third', sub)).rejects.toMatchObject({ code: CHECK_VIOLATION });
    const other = await insert('other', null);
    await expect(
      pool.query('update genres set parent_id = $1 where id = $2', [other, main]),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  test('an artist without a clear origin cannot be published', async () => {
    const publish = (country: string | null, origin: string) =>
      pool.query(
        `insert into artists (name, sort_name, country_code, origin_status, status)
         values ('A', 'A', $1, $2, 'published')`,
        [country, origin],
      );
    await expect(publish(null, 'ok')).rejects.toMatchObject({ code: CHECK_VIOLATION });
    await expect(publish('HR', 'needs_review')).rejects.toMatchObject({ code: CHECK_VIOLATION });
    await expect(publish('HR', 'resolved')).resolves.toBeDefined();
  });

  test('a Deezer preview URL cannot be stored', async () => {
    const { rows } = await pool.query<{ id: number }>(
      `insert into artists (name, sort_name) values ('B', 'B') returning id`,
    );
    const insert = (provider: string) =>
      pool.query(
        `insert into tracks (artist_id, provider, external_id, title, has_preview, preview_url, position)
         values ($1, $2, '1', 'T', true, 'https://example.test/a.m4a', 1)`,
        [rows[0]!.id, provider],
      );
    await expect(insert('deezer')).rejects.toMatchObject({ code: CHECK_VIOLATION });
    await expect(insert('itunes')).resolves.toBeDefined();
  });

  test('a user has one favourites collection and unique e-mail in any letter case', async () => {
    const register = (email: string) =>
      pool.query<{ id: number }>(
        `insert into users (email, password_hash, display_name) values ($1, 'x', 'U') returning id`,
        [email],
      );
    const { rows } = await register('user@example.test');
    await expect(register('USER@example.test')).rejects.toMatchObject({ code: UNIQUE_VIOLATION });

    const favourites = (name: string) =>
      pool.query('insert into collections (user_id, name, is_favourites) values ($1, $2, true)', [
        rows[0]!.id,
        name,
      ]);
    await favourites('Favourites');
    await expect(favourites('More')).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  test('a failed transaction leaves nothing behind', async () => {
    const before = await count('artists');
    await expect(
      withTransaction(pool, async (client) => {
        await client.query(`insert into artists (name, sort_name) values ('C', 'C')`);
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');
    expect(await count('artists')).toBe(before);
  });
});
