import {
  countryArtistsSchema,
  countryDetailsSchema,
  discoverySchema,
  errorResponseSchema,
  type FilterOptions,
  filterOptionsSchema,
  type Filters,
} from '@sonomad/shared';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, expect, inject, test, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { loadGeography } from '../src/db/geographyData.ts';
import { createPool } from '../src/db/pool.ts';
import { seedGeography } from '../src/db/seed.ts';
import { discover as choose } from '../src/modules/discovery/discovery.service.ts';
import type { AudioProvider, ProviderName } from '../src/providers/AudioProvider.ts';

const ORIGIN = 'http://localhost:5173';
const pool = createPool(inject('databaseUrl'));
const refreshDeezer = vi.fn<AudioProvider['refreshPreview']>();
const refreshItunes = vi.fn<AudioProvider['refreshPreview']>();

function createServer(names: ProviderName[] = ['deezer', 'itunes']) {
  const providers = names.map((name) => ({
    name,
    lookupArtists: vi.fn(),
    searchArtist: vi.fn(),
    refreshPreview: name === 'deezer' ? refreshDeezer : refreshItunes,
  }));
  return createApp({
    pool,
    logger: pino({ level: 'silent' }),
    config: { CLIENT_ORIGIN: ORIGIN, SESSION_SECRET: 'x'.repeat(32) },
    providers,
  });
}
const app = createServer();

type Agent = ReturnType<typeof request.agent>;
const post = (agent: Agent, path: string, body: object = {}) =>
  agent.post(`/api${path}`).set('Origin', ORIGIN).send(body);

async function discover(agent: Agent, filters: Filters = {}) {
  const response = await post(agent, '/discoveries', { filters }).expect(200);
  return discoverySchema.parse(response.body);
}

beforeAll(async () => {
  await pool.query('truncate regions, countries, genres, artists, session cascade');
  await seedGeography(pool, loadGeography());
  await pool.query(`
    insert into genres (slug, name) values ('rock', 'Rock'), ('folk', 'Folk');
    insert into genres (slug, name, parent_id)
      select 'punk-rock', 'punk rock', id from genres where slug = 'rock';
    insert into artists (name, sort_name, type, country_code, status, description,
        description_source, image_url, image_credit)
      values ('Zagreb Rock', 'Zagreb Rock', 'band', 'HR', 'published', 'Band from Zagreb.',
          'generated', 'https://example.test/a.jpg', 'Deezer'),
        ('Zagreb Folk', 'Zagreb Folk', 'solo', 'HR', 'published', null, null, null, null),
        ('Bamako Folk', 'Bamako Folk', 'solo', 'ML', 'published', null, null, null, null),
        ('Hidden', 'Hidden', 'solo', 'JP', 'hidden', null, null, null, null);
    update artists set primary_genre_id = (select id from genres where slug = 'rock')
      where name = 'Zagreb Rock';
    insert into artist_genres (artist_id, genre_id, weight, source)
      select a.id, g.id, 1, 'musicbrainz' from artists a, genres g
      where (a.name = 'Zagreb Rock' and g.slug = 'punk-rock')
        or (a.name like '%Folk' and g.slug = 'folk');
    insert into tracks (artist_id, provider, external_id, title, has_preview, position)
      select id, 'deezer', 'd' || id, 'Second', true, 2 from artists
      union all select id, 'deezer', 'c' || id, 'First', true, 1 from artists;
    update tracks set provider = 'itunes', preview_url = 'https://example.test/old.m4a'
      where artist_id = (select id from artists where name = 'Bamako Folk');
  `);
});
afterAll(() => pool.end());

test('returns everything that the sidebar shows', async () => {
  const { artist, country, tracks } = await discover(request.agent(app), { genre: 'rock' });
  expect(artist).toEqual({
    id: expect.any(Number) as number,
    name: 'Zagreb Rock',
    type: 'band',
    genre: 'punk rock',
    picture: { url: 'https://example.test/a.jpg', credit: 'Deezer', license: null, pageUrl: null },
    description: { text: 'Band from Zagreb.', source: 'generated', url: null },
  });
  expect(country).toMatchObject({ code: 'HR', name: 'Croatia', region: { slug: 'balkans' } });
  expect(tracks.map((track) => track.title)).toEqual(['First', 'Second']);
});

test('a guest gets every artist once, and then the one seen longest ago', async () => {
  const agent = request.agent(app);
  const names: string[] = [];
  for (let i = 0; i < 5; i += 1) names.push((await discover(agent)).artist.name);
  expect(names.slice(0, 3).sort()).toEqual(['Bamako Folk', 'Zagreb Folk', 'Zagreb Rock']);
  expect(names.slice(3)).toEqual(names.slice(0, 2));
});

test.each<[Filters, string[]]>([
  [{ continent: 'Africa' }, ['Bamako Folk']],
  [{ region: 'balkans' }, ['Zagreb Folk', 'Zagreb Rock']],
  [{ region: 'mediterranean', type: 'band' }, ['Zagreb Rock']],
  [{ country: 'ML' }, ['Bamako Folk']],
  [{ subgenre: 'punk-rock' }, ['Zagreb Rock']],
  [{ genre: 'folk' }, ['Bamako Folk', 'Zagreb Folk']],
])('the filters %o offer only the artists that match', async (filters, expected) => {
  const agent = request.agent(app);
  const names = new Set<string>();
  for (let i = 0; i < 3; i += 1) names.add((await discover(agent, filters)).artist.name);
  expect([...names].sort()).toEqual(expected);
});

test('returns NO_MATCH when nothing matches and rejects unknown filters', async () => {
  const agent = request.agent(app);
  const none = await post(agent, '/discoveries', { filters: { country: 'JP' } }).expect(404);
  expect(errorResponseSchema.parse(none.body).error.code).toBe('NO_MATCH');
  await post(agent, '/discoveries', { filters: { popularity: 1 } }).expect(400);
});

test('works with one provider and offers only its artists', async () => {
  const agent = request.agent(createServer(['itunes']));
  const names = [await discover(agent), await discover(agent)].map(({ artist }) => artist.name);
  expect(names).toEqual(['Bamako Folk', 'Bamako Folk']);
});

const getOptions = async (filters: Filters = {}) =>
  filterOptionsSchema.parse(
    (await request(app).get('/api/filters').query(filters).expect(200)).body,
  );
const listed = (options: FilterOptions) =>
  Object.fromEntries(
    Object.entries(options).map(([name, list]) => [
      name,
      list.map((option) => `${option.value} ${option.count}`),
    ]),
  );

test('offers the values of every filter with the number of artists', async () => {
  const options = await getOptions();
  expect(listed(options)).toMatchObject({
    continent: ['Europe 2', 'Africa 1'],
    country: ['HR 2', 'ML 1'],
    genre: ['folk 2', 'rock 1'],
    subgenre: ['punk-rock 1'],
    type: ['solo 2', 'band 1'],
  });
  // Main and extra regions.
  expect(listed(options).region).toEqual(
    expect.arrayContaining(['balkans 2', 'mediterranean 2', 'west-africa 1']),
  );
});

test('a filter is offered with regard to the others, but not to its own value', async () => {
  expect(listed(await getOptions({ country: 'HR', type: 'solo' }))).toMatchObject({
    country: ['HR 1', 'ML 1'],
    genre: ['folk 1'],
    subgenre: [],
    type: ['band 1', 'solo 1'],
  });
  expect(listed(await getOptions({ subgenre: 'punk-rock' })).genre).toEqual(['rock 1']);
  expect(listed(await getOptions({ genre: 'folk' })).subgenre).toEqual([]);
  await request(app).get('/api/filters').query({ popularity: 1 }).expect(400);
});

test('no offered combination of two filters leads to an empty result', async () => {
  for (const [first, values] of Object.entries(await getOptions())) {
    for (const { value } of values) {
      const chosen: Filters = { [first]: value };
      for (const [second, others] of Object.entries(await getOptions(chosen))) {
        for (const other of others) {
          // Not through the API, which allows only 60 discoveries in a minute.
          const filters: Filters = { ...chosen, [second]: other.value };
          await choose(pool, filters, [], { providers: ['deezer', 'itunes'], random: Math.random });
        }
      }
    }
  }
});

test('shows a country with its genres and a page of artists', async () => {
  await pool.query(
    `update countries set description = 'Music.', description_source = 'wikipedia',
       description_url = 'https://example.test/hr' where code = 'HR'`,
  );
  const details = await request(app).get('/api/countries/HR').expect(200);
  expect(countryDetailsSchema.parse(details.body)).toEqual({
    code: 'HR',
    description: { text: 'Music.', source: 'wikipedia', url: 'https://example.test/hr' },
    genres: [
      { slug: 'folk', name: 'Folk', count: 1 },
      { slug: 'rock', name: 'Rock', count: 1 },
    ],
  });
  const list = async (path: string) =>
    countryArtistsSchema.parse((await request(app).get(`/api/countries/${path}`).expect(200)).body);
  expect(await list('HR/artists')).toMatchObject({
    artists: [{ name: 'Zagreb Folk' }, { name: 'Zagreb Rock' }],
    page: 1,
    pageCount: 1,
  });
  expect(await list('HR/artists?page=2')).toMatchObject({ artists: [], pageCount: 1 });
  // Hidden artists are not listed.
  expect(await list('JP/artists')).toEqual({ artists: [], page: 1, pageCount: 0 });
  await request(app).get('/api/countries/XX').expect(404);
  await request(app).get('/api/countries/HR/artists?page=0').expect(400);
});

test('finds a similar artist, also one already seen when there is no other', async () => {
  const agent = request.agent(app);
  const { artist } = await discover(agent, { country: 'ML' });
  const similar = async () => {
    const response = await post(agent, '/discoveries/similar', { artistId: artist.id }).expect(200);
    return discoverySchema.parse(response.body).artist.name;
  };
  expect(await similar()).toBe('Zagreb Folk');
  expect(await similar()).toBe('Zagreb Folk');
});

test('says when there is no similar artist', async () => {
  const agent = request.agent(app);
  const { artist } = await discover(agent, { genre: 'rock' });
  const none = await post(agent, '/discoveries/similar', { artistId: artist.id }).expect(404);
  expect(errorResponseSchema.parse(none.body).error.code).toBe('NO_SIMILAR');
  await post(agent, '/discoveries/similar', { artistId: 999999 }).expect(404);
  await post(agent, '/discoveries/similar').expect(400);
});

test('an artist without a genre leads to one from the same region', async () => {
  await pool.query(`
    insert into artists (name, sort_name, type, country_code, status)
      values ('Belgrade Unknown', 'Belgrade Unknown', 'solo', 'RS', 'published');
    insert into tracks (artist_id, provider, external_id, title, has_preview, position)
      select id, 'deezer', 'b1', 'Only', true, 1 from artists where name = 'Belgrade Unknown'`);
  try {
    const agent = request.agent(app);
    const { artist } = await discover(agent, { country: 'RS' });
    const names = new Set<string>();
    for (let i = 0; i < 2; i += 1) {
      const response = await post(agent, '/discoveries/similar', { artistId: artist.id });
      names.add(discoverySchema.parse(response.body).artist.name);
    }
    expect([...names].sort()).toEqual(['Zagreb Folk', 'Zagreb Rock']);
  } finally {
    await pool.query(`delete from artists where name = 'Belgrade Unknown'`);
  }
});

test('opens an artist by its link and counts it as seen', async () => {
  const { artist } = await discover(request.agent(app), { country: 'ML' });
  const agent = request.agent(app);
  const opened = await agent.get(`/api/artists/${artist.id}`).expect(200);
  expect(discoverySchema.parse(opened.body).artist.name).toBe('Bamako Folk');
  const names = [await discover(agent), await discover(agent)].map((item) => item.artist.name);
  expect(names).not.toContain('Bamako Folk');

  const { rows } = await pool.query<{ id: number }>(`select id from artists where name = 'Hidden'`);
  await agent.get(`/api/artists/${rows[0]!.id}`).expect(404);
  await agent.get('/api/artists/abc').expect(400);
});

test('refuses requests from other sites', async () => {
  const send = () => request(app).post('/api/discoveries');
  await send().send({}).expect(403);
  await send().set('Origin', 'https://example.test').send({}).expect(403);
  await send().set('Origin', ORIGIN).type('text/plain').send('{}').expect(403);
});

test('refreshes a preview, and stores only URLs that do not expire', async () => {
  const agent = request.agent(app);
  const trackOf = async (filters: Filters) => (await discover(agent, filters)).tracks[0]!;
  const stored = async (id: number) =>
    (await pool.query<{ preview_url: string }>('select preview_url from tracks where id = $1', [id]))
      .rows[0]!.preview_url;

  const deezer = await trackOf({ genre: 'rock' });
  refreshDeezer.mockResolvedValueOnce('https://example.test/fresh.mp3');
  const fresh = await post(agent, `/tracks/${deezer.id}/refresh-preview`).expect(200);
  expect(fresh.body).toEqual({ url: 'https://example.test/fresh.mp3' });
  expect(await stored(deezer.id)).toBeNull();

  const itunes = await trackOf({ country: 'ML' });
  expect(itunes.previewUrl).toBe('https://example.test/old.m4a');
  refreshItunes.mockResolvedValueOnce('https://example.test/new.m4a');
  await post(agent, `/tracks/${itunes.id}/refresh-preview`).expect(200);
  expect(await stored(itunes.id)).toBe('https://example.test/new.m4a');
});

test('reports a preview that is gone or cannot be loaded', async () => {
  const agent = request.agent(app);
  const { tracks } = await discover(agent, { genre: 'rock' });
  const path = `/tracks/${tracks[0]!.id}/refresh-preview`;
  refreshDeezer.mockResolvedValueOnce(null);
  await post(agent, path).expect(404);
  refreshDeezer.mockRejectedValueOnce(new Error('blocked'));
  const failed = await post(agent, path).expect(502);
  expect(errorResponseSchema.parse(failed.body).error.code).toBe('PROVIDER_ERROR');
  await post(agent, '/tracks/abc/refresh-preview').expect(400);
  await post(agent, '/tracks/999999/refresh-preview').expect(404);
});
