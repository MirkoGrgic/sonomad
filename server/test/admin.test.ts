import {
  adminArtistSchema,
  adminArtistsSchema,
  adminCountriesSchema,
  adminCountrySchema,
  adminGenreSchema,
  adminGenresSchema,
  adminRegionSchema,
  adminRegionsSchema,
  adminUsersSchema,
  audioProfileTracksSchema,
  audioSearchSchema,
  createdSchema,
  discoverySchema,
  errorResponseSchema,
  reviewCountsSchema,
  reviewItemSchema,
} from '@sonomad/shared';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeEach, expect, inject, test, vi } from 'vitest';
import type { z } from 'zod';
import { createApp } from '../src/app.ts';
import { loadGeography } from '../src/db/geographyData.ts';
import { createPool } from '../src/db/pool.ts';
import { seedGeography } from '../src/db/seed.ts';
import { findCandidates } from '../src/import/audioRepository.ts';
import type { AudioProvider, ProviderArtist } from '../src/providers/AudioProvider.ts';

const ORIGIN = 'http://localhost:5173';
const pool = createPool(inject('databaseUrl'));

const profile = (externalId: string, name: string, titles = ['One', 'Two']): ProviderArtist => ({
  externalId,
  name,
  url: `https://example.test/${externalId}`,
  pictureUrl: `https://example.test/${externalId}.jpg`,
  genre: 'Rock',
  tracks: titles.map((title, index) => ({
    externalId: `${externalId}${index}`,
    title,
    coverUrl: null,
    storeUrl: null,
    previewUrl: null,
  })),
});
const deezer = {
  name: 'deezer' as const,
  lookupArtists: vi.fn<AudioProvider['lookupArtists']>(),
  searchArtist: vi.fn<AudioProvider['searchArtist']>(),
  refreshPreview: vi.fn<AudioProvider['refreshPreview']>(),
};
const itunes = { ...deezer, name: 'itunes' as const, searchArtist: vi.fn<AudioProvider['searchArtist']>() };
const createServer = () =>
  createApp({
    pool,
    logger: pino({ level: 'silent' }),
    config: { CLIENT_ORIGIN: ORIGIN, SESSION_SECRET: 'x'.repeat(32) },
    providers: [deezer, itunes],
  });
let app = createServer();

type Agent = ReturnType<typeof request.agent>;
type Method = 'post' | 'put' | 'patch' | 'delete';
const send = (agent: Agent, method: Method, path: string, body: object = {}) =>
  agent[method](`/api${path}`).set('Origin', ORIGIN).send(body);
async function read<T>(schema: z.ZodType<T>, response: request.Test, status = 200): Promise<T> {
  return schema.parse((await response.expect(status)).body);
}
const failure = async (response: request.Test, status: number) =>
  (await read(errorResponseSchema, response, status)).error;

let admin: Agent;
let ids: Record<string, number> = {};
const artist = (name: string) =>
  read(adminArtistSchema, admin.get(`/api/admin/artists/${ids[name]}`));

async function register(email: string): Promise<{ agent: Agent; id: number }> {
  const agent = request.agent(app);
  const user = { displayName: email.split('@')[0], email, password: 'long enough' };
  await send(agent, 'post', '/auth/register', user).expect(201);
  const { rows } = await pool.query<{ id: number }>('select id from users where email = $1', [email]);
  return { agent, id: rows[0]!.id };
}

beforeEach(async () => {
  vi.resetAllMocks();
  app = createServer();
  await pool.query(
    'truncate regions, countries, genres, artists, users, session, deleted_items cascade',
  );
  await seedGeography(pool, loadGeography());
  await pool.query(`
    insert into genres (slug, name) values ('rock', 'Rock'), ('jazz', 'Jazz');
    insert into genres (slug, name, parent_id)
      select 'punk', 'punk', id from genres where slug = 'rock';
    insert into genre_aliases (alias, genre_id) select slug, id from genres;
    insert into artists (mbid, name, sort_name, type, begin_year, country_code, origin_city,
        origin_status, status, image_url) values
      (gen_random_uuid(), 'Šaban', 'Šaban', 'solo', 1936, 'RS', 'Niš', 'ok', 'published', 'https://example.test/old.jpg'),
      (gen_random_uuid(), 'Termiti', 'Termiti', 'band', 1978, null, null, 'needs_review', 'review', null),
      (gen_random_uuid(), 'Manta', 'Manta', 'band', null, 'BO', null, 'ok', 'published', null),
      (gen_random_uuid(), 'Boa', 'Boa', null, null, 'HR', null, 'ok', 'review', null);
    insert into artist_providers (artist_id, provider, external_id, match_method)
      select id, 'deezer', id, 'name' from artists where status = 'published';
    insert into tracks (artist_id, provider, external_id, title, has_preview, position)
      select id, 'deezer', 'old' || n, 'Song ' || n, true, n
      from artists cross join generate_series(1, 3) n where status = 'published';
    insert into artist_genres (artist_id, genre_id, weight, source)
      select a.id, g.id, 5, 'musicbrainz' from artists a, genres g
      where a.name = 'Šaban' and g.slug = 'punk';
    update artists set primary_genre_id = (select id from genres where slug = 'rock')
      where name = 'Šaban';
    insert into artist_origin_evidence (artist_id, source, city, country_code)
      select id, 'musicbrainz', 'Rijeka', 'HR' from artists where name = 'Termiti'
      union all select id, 'wikidata', null, 'HR' from artists where name = 'Termiti'
      union all select id, 'wikidata', null, 'FR' from artists where name = 'Manta';
    insert into artist_audio_checks (artist_id, provider, method, result)
      select id, 'deezer', 'name', 'ambiguous' from artists where name = 'Boa';
  `);
  const { rows } = await pool.query<{ id: number; name: string }>(
    `select id, name from artists union all select id, slug from genres
     union all select id, slug from regions`,
  );
  ids = Object.fromEntries(rows.map((row) => [row.name, row.id]));
  const account = await register('admin@example.test');
  await pool.query(`update users set role = 'admin'`);
  admin = account.agent;
});
afterAll(() => pool.end());

test('every route is closed for guests and ordinary users', async () => {
  const { agent: user } = await register('user@example.test');
  const routes: [Method | 'get', string][] = [
    ['get', '/artists'],
    ['post', '/artists'],
    ['get', '/artists/1'],
    ['patch', '/artists/1'],
    ['delete', '/artists/1'],
    ['put', '/artists/1/tracks'],
    ['delete', '/artists/1/tracks/1'],
    ['get', '/audio-search?q=a'],
    ['get', '/audio-profiles/deezer/1'],
    ['post', '/audio-previews'],
    ['get', '/review'],
    ['get', '/review/former'],
    ['post', '/review/1/resolve'],
    ['get', '/genres'],
    ['post', '/genres'],
    ['patch', '/genres/1'],
    ['delete', '/genres/1'],
    ['post', '/genres/1/aliases'],
    ['delete', '/genres/1/aliases/rock'],
    ['get', '/regions'],
    ['post', '/regions'],
    ['patch', '/regions/1'],
    ['delete', '/regions/1'],
    ['get', '/countries'],
    ['patch', '/countries/HR'],
    ['get', '/users'],
    ['patch', '/users/1'],
    ['get', '/anything'],
  ];
  for (const [method, path] of routes) {
    for (const [agent, status] of [[request.agent(app), 401], [user, 403]] as const) {
      const response = await agent[method](`/api/admin${path}`).set('Origin', ORIGIN).send({});
      expect([path, response.status]).toEqual([path, status]);
    }
  }
});

test('artists are found without accents and filtered by status and country', async () => {
  const list = (query: string) =>
    read(adminArtistsSchema, admin.get(`/api/admin/artists${query}`));
  expect(await list('?q=saban')).toMatchObject({
    total: 1,
    pageCount: 1,
    artists: [{ name: 'Šaban', country: { code: 'RS', name: 'Serbia' }, genre: 'Rock' }],
  });
  expect((await list('')).artists.map((item) => item.name)).toEqual([
    'Boa',
    'Manta',
    'Šaban',
    'Termiti',
  ]);
  expect((await list('?status=published&country=BO')).total).toBe(1);
  // The special characters of a pattern are ordinary text.
  expect((await list('?q=%25')).total).toBe(0);
});

test('a change is saved, refreshes the generated sentence and stops the import', async () => {
  const path = `/admin/artists/${ids['Šaban']}`;
  const changed = await read(
    adminArtistSchema,
    send(admin, 'patch', path, { name: ' Šaban Š. ', countryCode: 'HR', city: 'Zagreb' }),
  );
  expect(changed).toMatchObject({
    name: 'Šaban Š.',
    country: { code: 'HR' },
    city: 'Zagreb',
    description: { text: 'Artist from Zagreb, Croatia, born in 1936.', source: 'generated' },
    status: 'published',
  });
  await send(admin, 'patch', path, { description: 'Written by hand.' }).expect(200);
  await send(admin, 'patch', path, { city: '' }).expect(200);
  expect(await artist('Šaban')).toMatchObject({
    city: null,
    description: { text: 'Written by hand.', source: 'admin' },
  });
  await send(admin, 'patch', path, { description: '' }).expect(200);
  expect((await artist('Šaban')).description).toMatchObject({ source: 'generated' });

  expect(await findCandidates(pool, 'HR', ['deezer'], 'seed')).toMatchObject([{ name: 'Boa' }]);
  expect((await failure(send(admin, 'patch', path, { name: ' ' }), 400)).fields).toEqual({
    name: 'Enter a name.',
  });
  await failure(send(admin, 'patch', path, { countryCode: 'ZZ' }), 404);
  await failure(send(admin, 'patch', path, { status: 'published' }), 400);
});

test('the first chosen genre becomes the main one', async () => {
  const path = `/admin/artists/${ids['Šaban']}`;
  const change = (genreIds: number[]) => send(admin, 'patch', path, { genreIds });
  await change([ids.jazz!, ids.punk!, ids.rock!]).expect(200);
  expect((await artist('Šaban')).genres.map((genre) => genre.name)).toEqual([
    'Jazz',
    'punk',
    'Rock',
  ]);
  const { rows } = await pool.query(
    'select primary_genre_id as id from artists where id = $1',
    [ids['Šaban']],
  );
  expect(rows).toEqual([{ id: ids.jazz }]);
  await failure(change([999_999]), 404);
  expect((await artist('Šaban')).genres).toHaveLength(3);
  await change([]).expect(200);
});

test('a hidden artist cannot be discovered until it is shown again', async () => {
  const path = `/admin/artists/${ids['Šaban']}`;
  const visit = () => admin.get(`/api/artists/${ids['Šaban']}`);
  await send(admin, 'patch', path, { isHidden: true }).expect(200);
  await visit().expect(404);
  await send(admin, 'patch', path, { isHidden: false }).expect(200);
  await visit().expect(200);
});

test('after another profile is chosen, visitors hear its tracks and the import keeps them', async () => {
  deezer.lookupArtists.mockResolvedValue(new Map([['77', profile('77', 'Right one')]]));
  const path = `/admin/artists/${ids['Šaban']}/tracks`;
  const changed = await read(
    adminArtistSchema,
    send(admin, 'put', path, { provider: 'deezer', externalId: '77' }),
  );
  expect(changed).toMatchObject({
    name: 'Šaban',
    pictureUrl: 'https://example.test/77.jpg',
    profile: { externalId: '77', method: 'admin' },
  });
  const found = await read(discoverySchema, admin.get(`/api/artists/${ids['Šaban']}`));
  expect(found.tracks.map((track) => track.title)).toEqual(['One', 'Two']);
  expect(await findCandidates(pool, 'RS', ['deezer'], 'seed')).toEqual([]);
});

test('a profile without tracks takes the artist from the globe, a used one is refused', async () => {
  const choose = (externalId: string) =>
    send(admin, 'put', `/admin/artists/${ids['Šaban']}/tracks`, { provider: 'deezer', externalId });
  deezer.lookupArtists.mockImplementation(([id]) =>
    Promise.resolve(new Map([[id!, profile(id!, 'Someone', [])]])),
  );
  const used = await failure(choose(String(ids.Manta)), 409);
  expect(used.message).toBe('Manta uses this profile.');
  expect((await artist('Šaban')).tracks).toHaveLength(3);

  await choose('78').expect(200);
  expect(await artist('Šaban')).toMatchObject({ status: 'pending', tracks: [], profile: null });
  deezer.lookupArtists.mockResolvedValue(new Map());
  await failure(choose('79'), 404);
  deezer.lookupArtists.mockRejectedValue(new Error('down'));
  await failure(choose('80'), 502);
});

test('a single wrong track is removed', async () => {
  const [first, second] = (await artist('Šaban')).tracks;
  const path = `/admin/artists/${ids['Šaban']}/tracks/${first!.id}`;
  const left = await read(adminArtistSchema, send(admin, 'delete', path));
  expect(left.tracks.map((track) => track.id)).toContain(second!.id);
  const { rows } = await pool.query(
    'select position from tracks where artist_id = $1 order by position',
    [ids['Šaban']],
  );
  expect(rows).toEqual([{ position: 1 }, { position: 2 }]);
  await failure(send(admin, 'delete', path), 404);
});

test('an artist is added from a profile and can be discovered', async () => {
  deezer.lookupArtists.mockResolvedValue(new Map([['90', profile('90', 'New one')]]));
  const body = { provider: 'deezer', externalId: '90', countryCode: 'ML' };
  const { id } = await read(createdSchema, send(admin, 'post', '/admin/artists', body), 201);
  expect(await read(discoverySchema, admin.get(`/api/artists/${id}`))).toMatchObject({
    artist: { name: 'New one', genre: 'Rock' },
    country: { code: 'ML' },
  });
  await failure(send(admin, 'post', '/admin/artists', body), 409);
  const { fields } = await failure(
    send(admin, 'post', '/admin/artists', { ...body, countryCode: '' }),
    400,
  );
  expect(fields).toEqual({ countryCode: 'Choose a country.' });
});

test('a deleted artist is remembered for the import', async () => {
  const path = `/admin/artists/${ids['Šaban']}`;
  await send(admin, 'delete', path).expect(204);
  await failure(send(admin, 'delete', path), 404);
  const { rows } = await pool.query('select kind from deleted_items');
  expect(rows).toEqual([{ kind: 'artist' }]);
});

test('the search shows profiles of both providers and who uses them', async () => {
  const candidate = { externalId: String(ids.Manta), name: 'Manta', url: null, pictureUrl: null };
  deezer.searchArtist.mockResolvedValue([{ ...candidate, genre: null }]);
  itunes.searchArtist.mockResolvedValue([{ ...candidate, genre: 'Rock' }]);
  const search = () => admin.get('/api/admin/audio-search?q=manta');
  expect(await read(audioSearchSchema, search())).toMatchObject({
    profiles: [
      { provider: 'deezer', usedBy: { name: 'Manta' } },
      { provider: 'itunes', usedBy: null },
    ],
    failed: [],
  });
  itunes.searchArtist.mockRejectedValue(new Error('down'));
  expect(await read(audioSearchSchema, search())).toMatchObject({ failed: ['itunes'] });
  deezer.searchArtist.mockRejectedValue(new Error('down'));
  await failure(search(), 502);
});

test('tracks of a profile can be heard before it is chosen', async () => {
  deezer.lookupArtists.mockResolvedValue(new Map([['77', profile('77', 'Right one')]]));
  const { tracks } = await read(
    audioProfileTracksSchema,
    admin.get('/api/admin/audio-profiles/deezer/77'),
  );
  expect(tracks).toMatchObject([{ externalId: '770', provider: 'deezer' }, { title: 'Two' }]);
  deezer.refreshPreview.mockResolvedValue('https://example.test/fresh.mp3');
  const listen = () =>
    send(admin, 'post', '/admin/audio-previews', { provider: 'deezer', externalId: '770' });
  expect((await listen().expect(200)).body).toEqual({ url: 'https://example.test/fresh.mp3' });
  deezer.refreshPreview.mockResolvedValue(null);
  await failure(listen(), 404);
});

test('the review offers one artist at a time and forgets decided ones', async () => {
  const counts = () => read(reviewCountsSchema, admin.get('/api/admin/review'));
  const next = async (path: string) =>
    (await read(reviewItemSchema, admin.get(`/api/admin/review/${path}`))).artist?.name;
  expect(await counts()).toEqual({ former: 1, differs: 1, audio: 1 });
  expect(await next('former')).toBe('Termiti');
  expect(await next(`former?skip=${ids.Termiti}`)).toBeUndefined();
  expect(await next('differs')).toBe('Manta');
  expect(await next('audio')).toBe('Boa');

  const resolved = await read(
    adminArtistSchema,
    send(admin, 'post', `/admin/review/${ids.Termiti}/resolve`, { countryCode: 'HR' }),
  );
  expect(resolved).toMatchObject({ isOriginUnclear: false, country: { code: 'HR' } });
  // The import may still look for the tracks.
  const candidates = await findCandidates(pool, 'HR', ['deezer'], 'seed');
  expect(candidates.map((item) => item.name).sort()).toEqual(['Boa', 'Termiti']);

  await send(admin, 'post', `/admin/review/${ids.Manta}/resolve`, { countryCode: 'BO' }).expect(200);
  await send(admin, 'patch', `/admin/artists/${ids.Boa}`, { isHidden: true }).expect(200);
  expect(await counts()).toEqual({ former: 0, differs: 0, audio: 0 });
});

test('genres are listed, moved to another main genre and deleted', async () => {
  const list = await read(adminGenresSchema, admin.get(`/api/admin/genres?main=${ids.rock}`));
  expect(list.genres).toMatchObject([
    { name: 'Rock', parent: null, artistCount: 1 },
    { name: 'punk', parent: { name: 'Rock' }, artistCount: 1 },
  ]);
  const path = `/admin/genres/${ids.punk}`;
  const moved = await read(
    adminGenreSchema,
    send(admin, 'patch', path, { parentId: ids.jazz, homeRegionId: ids.balkans }),
  );
  expect(moved).toMatchObject({ parent: { name: 'Jazz' }, homeRegion: { name: 'Balkans' } });
  const mainGenre = async () =>
    (await pool.query<{ id: number | null }>(
      `select primary_genre_id as id from artists where name = 'Šaban'`,
    )).rows;
  expect(await mainGenre()).toEqual([{ id: ids.jazz }]);

  await failure(send(admin, 'patch', path, { parentId: null }), 400);
  await failure(send(admin, 'patch', `/admin/genres/${ids.rock}`, { parentId: ids.jazz }), 400);
  await failure(send(admin, 'delete', `/admin/genres/${ids.rock}`), 403);
  await send(admin, 'delete', path).expect(204);
  expect(await mainGenre()).toEqual([{ id: null }]);
  const { rows } = await pool.query('select kind, key from deleted_items order by kind');
  expect(rows).toEqual([
    { kind: 'genre', key: 'punk' },
    { kind: 'genre_alias', key: 'punk' },
  ]);
});

test('a new genre has its own name as an alias, and an alias has one genre', async () => {
  const add = (name: string) => send(admin, 'post', '/admin/genres', { name, parentId: ids.rock });
  const { id } = await read(createdSchema, add('Ča-val'), 201);
  expect((await failure(add('Jazz'), 409)).fields).toEqual({
    name: 'This name already belongs to Jazz.',
  });
  const aliases = `/admin/genres/${id}/aliases`;
  await failure(send(admin, 'post', aliases, { alias: 'JAZZ' }), 409);
  const added = await read(adminGenreSchema, send(admin, 'post', aliases, { alias: 'Istra rock' }));
  expect(added.aliases).toEqual(['caval', 'istrarock']);
  await send(admin, 'delete', `${aliases}/caval`).expect(200);
  await failure(send(admin, 'delete', `${aliases}/caval`), 404);
});

test('extra regions are created and deleted, main regions only change', async () => {
  const { id } = await read(createdSchema, send(admin, 'post', '/admin/regions', { name: 'Alps' }), 201);
  const path = `/admin/regions/${id}`;
  await send(admin, 'patch', path, { countryCodes: ['CH', 'SI', 'ZZ'] }).expect(200);
  const { regions } = await read(adminRegionsSchema, admin.get('/api/admin/regions'));
  expect(regions.find((region) => region.id === id)).toMatchObject({
    kind: 'extra',
    countries: [{ name: 'Slovenia' }, { name: 'Switzerland' }],
  });
  await failure(send(admin, 'patch', path, { name: 'Balkans' }), 409);
  await failure(send(admin, 'patch', path, { color: '#E8607C' }), 403);
  await send(admin, 'delete', path).expect(204);

  const balkans = `/admin/regions/${ids.balkans}`;
  const { fields } = await failure(send(admin, 'patch', balkans, { color: '#24505A' }), 400);
  expect(fields).toEqual({ color: 'This colour is too dark for the text on it.' });
  const changed = await read(adminRegionSchema, send(admin, 'patch', balkans, { color: '#f0b83e' }));
  expect(changed.color).toBe('#F0B83E');
  await failure(send(admin, 'delete', balkans), 403);
  await failure(send(admin, 'patch', balkans, { countryCodes: [] }), 403);
});

test('a country gets another description and other regions', async () => {
  const { regions } = await read(adminRegionsSchema, admin.get('/api/admin/regions'));
  const id = (name: string) => regions.find((region) => region.name === name)!.id;
  const path = '/admin/countries/HR';
  const changed = await read(
    adminCountrySchema,
    send(admin, 'patch', path, {
      description: 'Klapa and more.',
      regionId: id('Nordics'),
      extraRegionIds: [id('Baltics'), id('Balkans')],
    }),
  );
  expect(changed).toMatchObject({
    region: { name: 'Nordics' },
    extraRegions: [{ name: 'Baltics' }],
    description: { text: 'Klapa and more.', source: 'admin' },
  });
  await failure(send(admin, 'patch', path, { regionId: id('Baltics') }), 400);
  await send(admin, 'patch', path, { description: '' }).expect(200);
  const { countries } = await read(adminCountriesSchema, admin.get('/api/admin/countries'));
  expect(countries.length).toBeGreaterThan(200);
  expect(await read(adminCountrySchema, admin.get(`/api${path}`))).toMatchObject({
    description: null,
  });
});

test('an administrator changes roles and access of others, but not their own', async () => {
  const { agent: user, id } = await register('user@example.test');
  const { users } = await read(adminUsersSchema, admin.get('/api/admin/users?q=ADMIN@'));
  expect(users).toMatchObject([{ displayName: 'admin', role: 'admin', isActive: true }]);
  const own = `/admin/users/${users[0]!.id}`;
  await failure(send(admin, 'patch', own, { role: 'user' }), 403);
  await failure(send(admin, 'patch', own, { isActive: false }), 403);

  await send(admin, 'patch', `/admin/users/${id}`, { role: 'admin' }).expect(200);
  await user.get('/api/admin/users').expect(200);
  await send(admin, 'patch', `/admin/users/${id}`, { isActive: false }).expect(200);
  await user.get('/api/admin/users').expect(401);
  await failure(
    send(user, 'post', '/auth/sign-in', { email: 'user@example.test', password: 'long enough' }),
    403,
  );
  await failure(send(admin, 'patch', '/admin/users/999999', { role: 'user' }), 404);
  // The only administrator who can still sign in.
  await failure(send(admin, 'delete', '/me', { password: 'long enough' }), 403);
});
