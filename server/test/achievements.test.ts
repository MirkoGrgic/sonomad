import {
  type AdminChallenge,
  adminChallengeSchema,
  adminChallengesSchema,
  errorResponseSchema,
  listenCompletedSchema,
  listenStartedSchema,
  type MyBadge,
  myBadgesSchema,
  newBadgesSchema,
  passportSchema,
} from '@sonomad/shared';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.ts';
import { loadChallenges } from '../src/db/challengeData.ts';
import { loadGeography } from '../src/db/geographyData.ts';
import { createPool } from '../src/db/pool.ts';
import { seedChallenges, seedGeography } from '../src/db/seed.ts';

const ORIGIN = 'http://localhost:5173';
const pool = createPool(inject('databaseUrl'));
const app = createApp({
  pool,
  logger: pino({ level: 'silent' }),
  config: { CLIENT_ORIGIN: ORIGIN, SESSION_SECRET: 'x'.repeat(32) },
  providers: (['deezer', 'itunes'] as const).map((name) => ({
    name,
    lookupArtists: () => Promise.reject(new Error('not used')),
    searchArtist: () => Promise.reject(new Error('not used')),
    refreshPreview: () => Promise.reject(new Error('not used')),
  })),
});

type Agent = ReturnType<typeof request.agent>;
const send = (
  agent: Agent,
  method: 'post' | 'put' | 'patch' | 'delete',
  path: string,
  body: object = {},
) => agent[method](`/api${path}`).set('Origin', ORIGIN).send(body);
const code = (response: { body: unknown }) => errorResponseSchema.parse(response.body).error.code;

let accounts = 0;
/** The limit for registrations counts per address, so the accounts are stored directly. */
async function signIn(role = 'user'): Promise<{ agent: Agent; id: number }> {
  accounts += 1;
  const agent = request.agent(app);
  const email = `user${accounts}@example.test`;
  const password = 'long enough';
  if (accounts === 1) {
    await send(agent, 'post', '/auth/register', { displayName: 'Ana', email, password }).expect(201);
  } else {
    await pool.query(
      `insert into users (email, password_hash, display_name, avatar_key)
       select $1, password_hash, 'Ana', 'oud' from users where email = 'user1@example.test'`,
      [email],
    );
    await pool.query(
      `insert into collections (user_id, name, is_favourites)
       select id, 'Favourites', true from users where email = $1`,
      [email],
    );
  }
  const { rows } = await pool.query<{ id: number }>(
    'update users set role = $2 where email = $1 returning id',
    [email, role],
  );
  if (accounts > 1) await send(agent, 'post', '/auth/sign-in', { email, password }).expect(200);
  return { agent, id: rows[0]!.id };
}

let artists: Record<string, { id: number; trackId: number }> = {};

type Via = 'random' | 'similar' | 'country' | 'link' | 'collection';
async function start(agent: Agent, name: string, via: Via = 'random'): Promise<number> {
  const body = { trackId: artists[name]!.trackId, via };
  const response = await send(agent, 'post', '/listens', body).expect(201);
  return listenStartedSchema.parse(response.body).listenId;
}
const age = (listenId: number, interval: string) =>
  pool.query(`update listens set started_at = now() - $2::interval where id = $1`, [
    listenId,
    interval,
  ]);
async function listen(agent: Agent, name: string, via?: Via) {
  const id = await start(agent, name, via);
  await age(id, '11 seconds');
  const response = await send(agent, 'post', `/listens/${id}/complete`).expect(200);
  const { newStamp, badges } = listenCompletedSchema.parse(response.body);
  return { newStamp, badges: badges.map(({ title }) => title) };
}
const passportOf = async (agent: Agent) =>
  passportSchema.parse((await agent.get('/api/me/passport').expect(200)).body);
const badgesOf = async (agent: Agent): Promise<Record<string, MyBadge>> => {
  const { badges } = myBadgesSchema.parse((await agent.get('/api/me/badges').expect(200)).body);
  return Object.fromEntries(badges.map((badge) => [badge.title, badge]));
};

beforeAll(async () => {
  await pool.query(
    'truncate regions, countries, genres, artists, users, session, challenges, deleted_items cascade',
  );
  await seedGeography(pool, loadGeography());
  expect(await seedChallenges(pool, loadChallenges())).toBe(50);
  await pool.query(`
    insert into genres (slug, name) values ('rock', 'Rock'), ('folk', 'Folk');
    insert into genres (slug, name, parent_id, home_region_id) values
      ('punk', 'punk', (select id from genres where slug = 'rock'), null),
      ('sevdah', 'sevdalinka', (select id from genres where slug = 'folk'),
        (select id from regions where slug = 'balkans'));
    insert into artists (name, sort_name, country_code, status, primary_genre_id) values
      ('Zagreb', 'Zagreb', 'HR', 'published', (select id from genres where slug = 'rock')),
      ('Split', 'Split', 'HR', 'published', (select id from genres where slug = 'rock')),
      ('Sarajevo', 'Sarajevo', 'BA', 'published', (select id from genres where slug = 'folk')),
      ('Mostar', 'Mostar', 'BA', 'published', null),
      ('Madrid', 'Madrid', 'ES', 'published', (select id from genres where slug = 'rock')),
      ('Wellington', 'Wellington', 'NZ', 'published', null),
      ('Hidden', 'Hidden', 'RS', 'hidden', null);
    insert into tracks (artist_id, provider, external_id, title, has_preview, position)
      select id, 'deezer', 'd' || id, 'Song', true, 1 from artists;
    insert into artist_genres (artist_id, genre_id, weight, source)
      select a.id, g.id, 1, 'admin' from artists a join genres g on g.slug =
        case a.name when 'Zagreb' then 'punk' when 'Sarajevo' then 'sevdah' end;
  `);
  const { rows } = await pool.query<{ name: string; id: number; trackId: number }>(
    `select a.name, a.id, t.id as "trackId" from artists a join tracks t on t.artist_id = a.id`,
  );
  artists = Object.fromEntries(rows.map(({ name, ...ids }) => [name, ids]));
});
beforeEach(async () => {
  await pool.query('truncate listens, passport_stamps, user_badges, discoveries');
});
afterAll(() => pool.end());

test('a stamp needs 10 seconds and comes once per country', async () => {
  const { agent } = await signIn();
  const id = await start(agent, 'Zagreb');
  expect(code(await send(agent, 'post', `/listens/${id}/complete`).expect(409))).toBe(
    'LISTEN_NOT_COMPLETE',
  );
  expect((await passportOf(agent)).stamps).toEqual([]);

  await age(id, '9 seconds');
  await send(agent, 'post', `/listens/${id}/complete`).expect(409);
  await age(id, '11 minutes');
  await send(agent, 'post', `/listens/${id}/complete`).expect(409);
  await age(id, '10 seconds');
  const first = await send(agent, 'post', `/listens/${id}/complete`).expect(200);
  expect(listenCompletedSchema.parse(first.body)).toMatchObject({
    newStamp: 'HR',
    badges: [{ title: 'First steps', artworkKey: 'footprint', metal: 'bronze' }],
  });
  // The same listen counts once, and so does a second artist of the country.
  await send(agent, 'post', `/listens/${id}/complete`).expect(409);
  expect(await listen(agent, 'Split')).toEqual({ newStamp: null, badges: [] });

  const { stamps, regions, genres } = await passportOf(agent);
  expect(stamps).toMatchObject([
    { code: 'HR', name: 'Croatia', region: { slug: 'balkans', color: '#E8607C' } },
  ]);
  expect(regions).toHaveLength(16);
  expect(regions.find(({ slug }) => slug === 'balkans')).toMatchObject({ visited: 1, total: 2 });
  expect(genres).toEqual(['Rock']);
});

test('only the owner can complete a listen, and guests have none', async () => {
  const ana = await signIn();
  const ben = await signIn();
  const guest = request.agent(app);
  const id = await start(ana.agent, 'Zagreb');
  await age(id, '11 seconds');
  await send(ben.agent, 'post', `/listens/${id}/complete`).expect(409);
  await send(guest, 'post', `/listens/${id}/complete`).expect(401);
  await send(guest, 'post', '/listens', { trackId: 1, via: 'random' }).expect(401);
  await guest.get('/api/me/passport').expect(401);
  await guest.get('/api/me/badges').expect(401);
  const hidden = { trackId: artists.Hidden!.trackId, via: 'random' };
  await send(ana.agent, 'post', '/listens', hidden).expect(404);
  expect((await passportOf(ben.agent)).stamps).toEqual([]);
});

test('badges show their progress and are awarded once', async () => {
  const { agent, id } = await signIn();
  await listen(agent, 'Zagreb');
  await listen(agent, 'Sarajevo');
  // Croatia and Bosnia and Herzegovina are all Balkan countries that have artists here.
  let badges = await badgesOf(agent);
  expect(Object.keys(badges)).toHaveLength(50);
  expect(badges['Through the Balkans']).toMatchObject({ progress: 2, needed: 2 });
  expect(badges['Through the Balkans']!.earnedAt).not.toBeNull();
  expect(badges['On the road']).toMatchObject({ progress: 2, needed: 5, earnedAt: null });
  expect(badges['Curious ear']).toMatchObject({ progress: 2, needed: 3 });
  expect(badges['Side roads']).toMatchObject({ progress: 2, needed: 10 });
  expect(badges['Local sound']).toMatchObject({ progress: 1, needed: 3 });
  expect(badges['Common thread']).toMatchObject({ progress: 1, needed: 5 });
  expect(badges['Warm-up']).toMatchObject({ progress: 2, needed: 10 });

  // Two completions at the same moment give one badge, not two.
  await pool.query('delete from user_badges where user_id = $1', [id]);
  const ids = [await start(agent, 'Zagreb'), await start(agent, 'Split')];
  for (const listenId of ids) await age(listenId, '11 seconds');
  const answers = await Promise.all(
    ids.map((listenId) => send(agent, 'post', `/listens/${listenId}/complete`).expect(200)),
  );
  const titles = answers.flatMap(({ body }) =>
    listenCompletedSchema.parse(body).badges.map(({ title }) => title),
  );
  expect(titles.sort()).toEqual(['First steps', 'Through the Balkans']);
  badges = await badgesOf(agent);
  expect(badges['First steps']!.earnedAt).not.toBeNull();
});

test('distant countries, small scenes and rows of similar artists are recognised', async () => {
  const { agent } = await signIn();
  await listen(agent, 'Madrid');
  let badges = await badgesOf(agent);
  expect(badges['Small scene']!.earnedAt).not.toBeNull();
  expect(badges['Long haul']).toMatchObject({ progress: 0, needed: 18_000 });
  // Madrid and Wellington are almost on the opposite sides of the Earth.
  expect((await listen(agent, 'Wellington')).badges).toContain('Long haul');

  await listen(agent, 'Zagreb', 'similar');
  await listen(agent, 'Zagreb', 'similar');
  await listen(agent, 'Split', 'similar');
  await listen(agent, 'Mostar', 'link');
  await listen(agent, 'Sarajevo', 'similar');
  badges = await badgesOf(agent);
  expect(badges['Kindred sounds']).toMatchObject({ progress: 2, needed: 5 });
});

test('a collection can complete a challenge', async () => {
  const { agent, id } = await signIn();
  await pool.query(`update challenges set rule_params = '{"amount": 3}' where slug = 'packed-suitcase'`);
  const { rows } = await pool.query<{ id: number }>(
    'select id from collections where user_id = $1',
    [id],
  );
  const save = async (name: string) => {
    const path = `/collections/${rows[0]!.id}/artists/${artists[name]!.id}`;
    const { body } = (await send(agent, 'put', path).expect(200)) as { body: unknown };
    return newBadgesSchema.parse(body).badges.map(({ title }) => title);
  };
  expect(await save('Zagreb')).toEqual([]);
  expect(await save('Split')).toEqual([]);
  expect(await save('Madrid')).toEqual([]);
  expect(await save('Wellington')).toEqual(['Packed suitcase']);
  expect(await save('Mostar')).toEqual([]);
});

test('clearing the history keeps stamps and badges', async () => {
  const { agent, id } = await signIn();
  await agent.get(`/api/artists/${artists.Zagreb!.id}`).expect(200);
  await listen(agent, 'Zagreb');
  const count = async () =>
    (await pool.query('select 1 from discoveries where user_id = $1', [id])).rowCount;
  expect(await count()).toBe(1);
  await send(agent, 'delete', '/me/discoveries').expect(204);
  expect(await count()).toBe(0);
  expect((await passportOf(agent)).stamps).toHaveLength(1);
  expect((await badgesOf(agent))['First steps']!.earnedAt).not.toBeNull();
});

test('administrators manage challenges', async () => {
  const { agent } = await signIn('admin');
  const user = await signIn();
  await user.agent.get('/api/admin/challenges').expect(403);
  const list = async () =>
    adminChallengesSchema.parse((await agent.get('/api/admin/challenges').expect(200)).body)
      .challenges;
  expect(await list()).toHaveLength(50);

  const challenge = {
    title: 'Tour of Iberia',
    description: '1 country of Western Europe',
    ruleType: 'region_countries',
    amount: 1,
    region: 'western-europe',
    artworkKey: 'tent',
    metal: 'silver',
  };
  const wrong = async (change: object, field: string) => {
    const response = await send(agent, 'post', '/admin/challenges', { ...challenge, ...change });
    expect(Object.keys(errorResponseSchema.parse(response.body).error.fields ?? {})).toContain(field);
  };
  await wrong({ region: undefined }, 'region');
  await wrong({ region: 'nowhere' }, 'region');
  await wrong({ ruleType: 'listens_total' }, 'region');
  await wrong({ amount: 0 }, 'amount');
  await wrong({ title: ' ' }, 'title');
  await wrong({ artworkKey: 'drum' }, 'artworkKey');

  const created = await send(agent, 'post', '/admin/challenges', challenge).expect(201);
  const { id } = created.body as { id: number };
  const path = `/admin/challenges/${id}`;
  const show = async (): Promise<AdminChallenge> =>
    adminChallengeSchema.parse((await agent.get(`/api${path}`).expect(200)).body);
  expect(await show()).toMatchObject({
    region: { slug: 'western-europe', name: 'Western Europe' },
    isActive: true,
    earnedCount: 0,
  });

  expect((await listen(user.agent, 'Madrid')).badges).toContain('Tour of Iberia');
  await send(agent, 'delete', path).expect(403);
  await send(agent, 'patch', path, { isActive: false }).expect(200);
  // The badge stays with those who have it, and others do not see the challenge.
  expect((await badgesOf(user.agent))['Tour of Iberia']).toBeDefined();
  expect((await badgesOf(agent))['Tour of Iberia']).toBeUndefined();

  // The drawing is free now, until the challenge is switched on again.
  const other = { ...challenge, title: 'Camp' };
  const second = await send(agent, 'post', '/admin/challenges', other).expect(201);
  const again = await send(agent, 'patch', path, { isActive: true }).expect(409);
  expect(code(again)).toBe('ARTWORK_IN_USE');
  await send(agent, 'delete', `/admin/challenges/${(second.body as { id: number }).id}`).expect(204);
  const rule = { ruleType: 'listens_total', amount: 7 };
  await send(agent, 'patch', path, { isActive: true, title: 'Seven', rule }).expect(200);
  expect(await show()).toMatchObject({ title: 'Seven', amount: 7, region: null, earnedCount: 1 });

  // A deleted prepared challenge does not come back.
  const removed = (await list()).find(({ title }) => title === 'Archive')!;
  await send(agent, 'delete', `/admin/challenges/${removed.id}`).expect(204);
  expect(await seedChallenges(pool, loadChallenges())).toBe(0);
});
