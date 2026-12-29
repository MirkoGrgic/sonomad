import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { loadConfig } from '../../src/config.ts';
import { createPool } from '../../src/db/pool.ts';
import { artists } from '../../src/import/artists.ts';
import {
  findCandidates,
  findKnownNames,
  saveCheck,
} from '../../src/import/audioRepository.ts';
import type { ImportContext } from '../../src/import/context.ts';
import { genres } from '../../src/import/genres.ts';
import { geo } from '../../src/import/geo.ts';
import { publish } from '../../src/import/publish.ts';
import { findBrokenRules } from '../../src/import/report.ts';
import { removeArtist } from '../../src/modules/admin/adminArtists.service.ts';
import { addAlias, removeAlias, removeGenre } from '../../src/modules/admin/adminGenres.service.ts';
import { saveProfile } from '../../src/modules/artists/profiles.repository.ts';
import { refreshPublishing } from '../../src/modules/artists/publishing.service.ts';
import type { ProviderArtist } from '../../src/providers/AudioProvider.ts';

const pool = createPool(inject('databaseUrl'));
const context: ImportContext = {
  pool,
  config: loadConfig({
    DATABASE_URL: inject('databaseUrl'),
    SESSION_SECRET: 'x'.repeat(32),
  }),
  log: () => {},
  countries: undefined,
  provider: undefined,
};

const gid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A tiny MusicBrainz with the special cases of the origin of artists. */
beforeAll(async () => {
  await pool.query('truncate regions, countries, genres, artists cascade');
  await pool.query(`
    drop schema if exists mb cascade; create schema mb;
    create table mb.artist (id int, gid uuid, name text, sort_name text, begin_year int, type int,
      area int, begin_area int, normalised text);
    create table mb.artist_alias (artist int, name text, normalised text);
    create table mb.artist_type (id int, name text);
    create table mb.area (id int, name text, type int);
    create table mb.iso_3166_1 (area int, code text);
    create table mb.area_part (parent int, child int);
    create table mb.area_wikidata (area int, entity_id text);
    create table mb.artist_link (artist int, kind text, external_id text);
    create table mb.artist_name (artist int, normalised text);
    create table mb.genre (id int, gid uuid, name text);
    create table mb.genre_alias (genre int, name text);
    create table mb.tag (id int, normalised text);
    create table mb.artist_tag (artist int, tag int, count int);

    insert into mb.artist_type values (1, 'Person'), (2, 'Group'), (4, 'Character');
    insert into mb.area values (1, 'Croatia'), (2, 'Zagreb'), (3, 'Kosovo'), (4, 'Pristina'),
      (5, 'Yugoslavia'), (6, 'United States'), (7, 'Puerto Rico'), (8, 'San Juan'), (9, 'Taiwan'),
      (10, 'Disputed'), (11, 'Serbia'), (12, 'Zagreb County');
    insert into mb.iso_3166_1 values (1, 'HR'), (3, 'XK'), (5, 'YU'), (6, 'US'), (7, 'PR'),
      (9, 'TW'), (11, 'RS');
    insert into mb.area_part values (1, 12), (12, 2), (5, 2), (3, 4), (11, 3), (6, 7), (7, 8),
      (1, 10), (11, 10);
    insert into mb.area_wikidata values (2, 'Q1435');
    insert into mb.genre values (1, '${gid(901)}', 'rock'), (2, '${gid(902)}', 'turbo-folk'),
      (3, '${gid(903)}', 'punk rock'), (4, '${gid(904)}', 'not in the map');
    insert into mb.genre_alias values (2, 'turbofolk');
    insert into mb.tag values (1, 'rock'), (2, 'turbofolk'), (3, 'punkrock'), (4, 'seenlive');
  `);
  const people = [
    // id, name, type, area, begin area
    [1, 'Zagreb Band', 2, 1, 2],
    [2, 'Pristina Singer', 1, 4, null],
    [3, 'Yugoslav Band', 2, 5, 2],
    [4, 'Yugoslav Unknown', 2, 5, null],
    [5, 'San Juan Singer', 1, 8, null],
    [6, 'Taipei Band', 2, 9, null],
    [7, 'Disputed Band', 2, 10, null],
    [8, '[special]', null, 1, null],
    [9, 'Same Name', 1, 1, null],
    [10, 'Same Name', 1, 6, null],
  ];
  for (const [id, name, type, area, begin] of people) {
    await pool.query(
      `insert into mb.artist values ($1, $2, $3, $3, 1988, $4, $5, $6, $7)`,
      [id, gid(Number(id)), name, type, area, begin, String(name).toLowerCase().replace(/ /g, '')],
    );
  }
  await pool.query(`
    insert into mb.artist_name select id, normalised from mb.artist;
    insert into mb.artist_alias values (1, 'ZB', 'zb');
    insert into mb.artist_name values (1, 'zb');
    insert into mb.artist_link values (1, 'deezer', '200'), (1, 'deezer', '30'),
      (1, 'wikidata', 'Q1'), (3, 'wikidata', 'Q2'), (3, 'wikidata', 'Q3');
    insert into mb.artist_tag values (1, 1, 1), (1, 3, 5), (1, 4, 9), (2, 2, 3), (2, 1, 0);
  `);
  await geo(context);
  await genres(context);
  await artists(context);
});
afterAll(async () => {
  await pool.query('drop schema mb cascade');
  await pool.end();
});

const artistId = async (n: number) => {
  const { rows } = await pool.query<{ id: number }>('select id from artists where mbid = $1', [
    gid(n),
  ]);
  return rows[0]!.id;
};

test('assigns countries by the rules of the catalogue', async () => {
  const { rows } = await pool.query(
    `select name, country_code, origin_status, origin_city from artists order by mbid`,
  );
  const row = (name: string, country: string | null, city: string | null, status = 'ok') => ({
    name,
    country_code: country,
    origin_status: status,
    origin_city: city,
  });
  expect(rows).toEqual([
    row('Zagreb Band', 'HR', 'Zagreb'),
    row('Pristina Singer', 'RS', 'Pristina'),
    row('Yugoslav Band', null, 'Zagreb', 'needs_review'),
    row('Yugoslav Unknown', null, null, 'needs_review'),
    row('San Juan Singer', 'PR', 'San Juan'),
    row('Taipei Band', 'CN', null),
    // An area in two countries is unclear, and a name in brackets is not an artist.
    row('Same Name', 'HR', null),
    row('Same Name', 'US', null),
  ]);
});

test('stores genres, the primary genre and links', async () => {
  const id = await artistId(1);
  const { rows } = await pool.query(
    `select g.name, ag.weight from artist_genres ag join genres g on g.id = ag.genre_id
     where artist_id = $1 order by g.name`,
    [id],
  );
  expect(rows).toEqual([
    { name: 'punk rock', weight: 5 },
    { name: 'Rock', weight: 1 },
  ]);
  const primary = await pool.query(
    `select a.name, g.name as genre from artists a join genres g on g.id = a.primary_genre_id
     order by a.name`,
  );
  expect(primary.rows).toEqual([
    { name: 'Pristina Singer', genre: 'Regional pop' },
    { name: 'Zagreb Band', genre: 'Punk' },
  ]);
  const links = await pool.query('select provider, external_id from artist_providers');
  expect(links.rows).toEqual([{ provider: 'deezer', external_id: '30' }]);
  const wikidata = await pool.query('select entity_id from artist_wikidata');
  expect(wikidata.rows).toEqual([{ entity_id: 'Q1' }]);
});

test('knows which names are unique in MusicBrainz', async () => {
  const candidates = await findCandidates(pool, 'HR', ['deezer'], 'seed');
  const find = (name: string) => candidates.find((candidate) => candidate.name === name)!;
  expect(await findKnownNames(pool, find('Zagreb Band'))).toMatchObject({
    uniqueNames: new Set(['zagrebband', 'zb']),
  });
  expect(await findKnownNames(pool, find('Same Name'))).toMatchObject({
    names: new Set(['samename']),
    uniqueNames: new Set(),
  });
});

const found = (externalId: string): ProviderArtist => ({
  externalId,
  name: 'X',
  url: null,
  pictureUrl: 'https://cdn-images.dzcdn.net/x.jpg',
  genre: null,
  tracks: ['1', '2'].map((id) => ({
    externalId: id,
    title: `Track ${id}`,
    coverUrl: null,
    storeUrl: null,
    previewUrl: null,
  })),
});

test('publishes only artists that meet the rules, and keeps the work of administrators', async () => {
  const [published, former, hidden, sameName] = await Promise.all([1, 3, 2, 9].map(artistId));
  for (const [id, external] of [
    [published, '1'],
    [former, '2'],
    [hidden, '3'],
  ] as const) {
    expect(await saveProfile(pool, id!, 'deezer', 'name', found(external), undefined)).toBe(true);
  }
  // A profile belongs to one artist.
  expect(await saveProfile(pool, sameName!, 'deezer', 'name', found('1'), undefined)).toBe(false);
  await saveCheck(pool, sameName!, 'deezer', 'name', 'ambiguous');
  await pool.query(`update artists set status = 'hidden' where id = $1`, [hidden]);

  await publish(context);

  const status = async (id: number | undefined) => {
    const { rows } = await pool.query<{ status: string }>(
      'select status from artists where id = $1',
      [id],
    );
    return rows[0]!.status;
  };
  expect(await status(published)).toBe('published');
  expect(await status(former)).toBe('review');
  expect(await status(hidden)).toBe('hidden');
  expect(await status(sameName)).toBe('review');
  expect(await status(await artistId(5))).toBe('pending');

  // An administrator decides, and the next import does not change it.
  await pool.query(
    `update artists set country_code = 'RS', origin_status = 'resolved', is_edited = true,
       name = 'Corrected' where id = $1`,
    [former],
  );
  await refreshPublishing(pool, [former!]);
  await artists(context);
  await publish(context);
  const { rows } = await pool.query('select name, country_code, status from artists where id = $1', [
    former,
  ]);
  expect(rows).toEqual([{ name: 'Corrected', country_code: 'RS', status: 'published' }]);

  const broken = async () =>
    Object.entries(await findBrokenRules(pool)).flatMap(([rule, count]) => (count > 0 ? rule : []));
  expect(await broken()).toEqual([]);
  // Without the decision, the artist from a former country has only one source.
  await pool.query('update artists set is_edited = false, origin_status = $2 where id = $1', [
    former,
    'ok',
  ]);
  await pool.query('update tracks set has_preview = false where artist_id = $1', [published]);
  expect(await broken()).toEqual(['published without a preview', 'former country without agreement']);
});

test('does not bring back what an administrator deleted, and follows a new mapping', async () => {
  const genreId = async (name: string) => {
    const { rows } = await pool.query<{ id: number }>('select id from genres where name = $1', [
      name,
    ]);
    return rows[0]?.id;
  };
  await removeArtist(pool, await artistId(5));
  await removeGenre(pool, (await genreId('turbo-folk'))!);
  // The tag "punk rock" of the first artist now means jazz.
  await removeAlias(pool, (await genreId('punk rock'))!, 'punkrock');
  await addAlias(pool, (await genreId('Jazz'))!, 'punk rock');

  await genres(context);
  await artists(context);
  const { rows } = await pool.query('select 1 from artists where mbid = $1', [gid(5)]);
  expect(rows).toEqual([]);
  expect(await genreId('turbo-folk')).toBeUndefined();
  const { rows: own } = await pool.query<{ name: string }>(
    `select g.name from artist_genres ag join genres g on g.id = ag.genre_id
     where ag.artist_id = $1 order by g.name`,
    [await artistId(1)],
  );
  expect(own.map((genre) => genre.name)).toEqual(['Jazz', 'Rock']);
});
