import {
  type Collection,
  collectionDetailsSchema,
  collectionsSchema,
  currentUserSchema,
  discoverySchema,
  type ErrorCode,
  errorResponseSchema,
} from '@sonomad/shared';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, inject, test, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { loadGeography } from '../src/db/geographyData.ts';
import { createPool } from '../src/db/pool.ts';
import { seedGeography } from '../src/db/seed.ts';

const ORIGIN = 'http://localhost:5173';
const pool = createPool(inject('databaseUrl'));
const createServer = () =>
  createApp({
    pool,
    logger: pino({ level: 'silent' }),
    config: { CLIENT_ORIGIN: ORIGIN, SESSION_SECRET: 'x'.repeat(32) },
    providers: (['deezer', 'itunes'] as const).map((name) => ({
      name,
      lookupArtists: vi.fn(),
      searchArtist: vi.fn(),
      refreshPreview: vi.fn(),
    })),
  });
/** A new one for every test, so the limits of one do not count in another. */
let app = createServer();
let artistIds: number[] = [];

type Agent = ReturnType<typeof request.agent>;
type Method = 'post' | 'put' | 'patch' | 'delete';
const send = (agent: Agent, method: Method, path: string, body: object = {}) =>
  agent[method](`/api${path}`).set('Origin', ORIGIN).send(body);

const ana = { displayName: 'Ana', email: 'ana@example.test', password: 'long enough' };
const credentials = { email: ana.email, password: ana.password };

async function register(user: Partial<typeof ana> = {}): Promise<Agent> {
  const agent = request.agent(app);
  await send(agent, 'post', '/auth/register', { ...ana, ...user }).expect(201);
  return agent;
}

const currentUser = async (agent: Agent) =>
  currentUserSchema.parse((await agent.get('/api/me').expect(200)).body).user;
const listed = async (agent: Agent): Promise<Collection[]> =>
  collectionsSchema.parse((await agent.get('/api/collections').expect(200)).body).collections;
const failure = (response: { body: unknown }) => errorResponseSchema.parse(response.body).error;
const code = (response: { body: unknown }): ErrorCode => failure(response).code;

async function createCollection(agent: Agent, name: string): Promise<number> {
  const response = await send(agent, 'post', '/collections', { name }).expect(201);
  return (response.body as { id: number }).id;
}

beforeAll(async () => {
  await pool.query('truncate regions, countries, genres, artists, users, session cascade');
  await seedGeography(pool, loadGeography());
  await pool.query(`
    insert into artists (name, sort_name, country_code, status, image_url) values
      ('One', 'One', 'HR', 'published', 'https://example.test/one.jpg'),
      ('Two', 'Two', 'ML', 'published', null),
      ('Three', 'Three', 'JP', 'published', null),
      ('Hidden', 'Hidden', 'HR', 'hidden', null);
    insert into tracks (artist_id, provider, external_id, title, has_preview, position, cover_url)
      select id, 'deezer', 'd' || id, 'Song', true, 1, 'https://example.test/' || id || '.jpg'
      from artists where name <> 'Three';
    insert into tracks (artist_id, provider, external_id, title, has_preview, position)
      select id, 'deezer', 'd' || id, 'Song', true, 1 from artists where name = 'Three';
  `);
  const { rows } = await pool.query<{ id: number }>('select id from artists order by id');
  artistIds = rows.map((row) => row.id);
});
beforeEach(async () => {
  await pool.query('truncate users, session cascade');
  app = createServer();
});
afterAll(() => pool.end());

test('registration signs in, creates favourites and stores no plain password', async () => {
  const agent = await register();
  expect(await currentUser(agent)).toMatchObject({
    displayName: 'Ana',
    email: 'ana@example.test',
    role: 'user',
  });
  expect(await listed(agent)).toMatchObject([
    { name: 'Favourites', isFavourites: true, artistIds: [], covers: [] },
  ]);
  const { rows } = await pool.query<{ hash: string }>('select password_hash as hash from users');
  expect(rows[0]!.hash).toMatch(/^\$argon2id\$/);
  expect(await currentUser(request.agent(app))).toBeNull();
});

test('registration explains what is wrong with each field', async () => {
  const agent = await register();
  const invalid = await send(agent, 'post', '/auth/register', {
    displayName: ' ',
    email: 'ana',
    password: 'short',
  }).expect(400);
  expect(failure(invalid).fields).toEqual({
    displayName: 'Enter a name.',
    email: 'Enter a valid e-mail address.',
    password: 'Use at least 8 characters.',
  });
  const taken = await send(agent, 'post', '/auth/register', {
    ...ana,
    email: 'ANA@example.test',
  }).expect(409);
  expect(failure(taken)).toMatchObject({ code: 'EMAIL_TAKEN', fields: { email: expect.stringContaining('already') as string } });
  // Nobody can make themselves an administrator.
  await send(agent, 'post', '/auth/register', { ...ana, role: 'admin' }).expect(400);
});

test('signing in gives a new session, and signing out ends it', async () => {
  await register();
  const agent = request.agent(app);
  const cookie = (response: { headers: Record<string, unknown> }) =>
    String(response.headers['set-cookie']).split(';')[0];
  const asGuest = cookie(await send(agent, 'post', '/discoveries').expect(200));
  const signedIn = await send(agent, 'post', '/auth/sign-in', credentials).expect(200);
  expect(cookie(signedIn)).not.toBe(asGuest);
  expect(String(signedIn.headers['set-cookie'])).toMatch(/HttpOnly.*SameSite=Lax/i);
  expect((await currentUser(agent))?.displayName).toBe('Ana');
  await send(agent, 'post', '/auth/sign-out').expect(204);
  expect(await currentUser(agent)).toBeNull();
  // The old cookie is worthless, even if someone has kept it.
  const stolen = await request(app).get('/api/me').set('Cookie', cookie(signedIn)!);
  expect(currentUserSchema.parse(stolen.body).user).toBeNull();
});

test('a wrong password and an unknown address give the same answer, at most 10 times', async () => {
  await register();
  const attempt = (email: string) =>
    send(request.agent(app), 'post', '/auth/sign-in', { email, password: 'wrong' });
  const wrong = await attempt(ana.email).expect(401);
  const unknown = await attempt('nobody@example.test').expect(401);
  expect(code(wrong)).toBe('BAD_CREDENTIALS');
  expect(unknown.body).toEqual(wrong.body);
  for (let i = 0; i < 9; i += 1) await attempt(ana.email).expect(401);
  expect(code(await attempt(' ANA@example.test').expect(429))).toBe('RATE_LIMITED');
  await attempt('someone@example.test').expect(401);
});

test('a deactivated user is signed out and cannot sign in', async () => {
  const agent = await register();
  await pool.query('update users set is_active = false');
  expect(await currentUser(agent)).toBeNull();
  expect(code(await agent.get('/api/collections').expect(401))).toBe('NOT_SIGNED_IN');
  const response = await send(agent, 'post', '/auth/sign-in', credentials).expect(403);
  expect(code(response)).toBe('ACCOUNT_DEACTIVATED');
});

test('a user changes the name, the picture and, with the password, the e-mail', async () => {
  const agent = await register();
  await send(agent, 'patch', '/me', { displayName: 'Ana B', avatarKey: 'oud' }).expect(200);
  const missing = await send(agent, 'patch', '/me', { email: 'b@example.test' }).expect(400);
  expect(failure(missing).fields).toEqual({ password: 'Enter your password.' });
  const change = { email: 'b@example.test', password: 'wrong password' };
  const wrong = await send(agent, 'patch', '/me', change).expect(401);
  expect(failure(wrong).fields).toHaveProperty('password');
  await send(agent, 'patch', '/me', { ...change, password: ana.password }).expect(200);
  expect(await currentUser(agent)).toMatchObject({
    displayName: 'Ana B',
    avatarKey: 'oud',
    email: 'b@example.test',
  });
  await register({ email: 'c@example.test' });
  const taken = { email: 'c@example.test', password: ana.password };
  expect(code(await send(agent, 'patch', '/me', taken).expect(409))).toBe('EMAIL_TAKEN');
  await send(agent, 'patch', '/me', { avatarKey: 'piano' }).expect(400);
  await send(agent, 'patch', '/me', { role: 'admin' }).expect(400);
});

test('a new password signs out the other browsers', async () => {
  const agent = await register();
  const other = request.agent(app);
  await send(other, 'post', '/auth/sign-in', credentials).expect(200);
  const passwords = { currentPassword: 'wrong', newPassword: 'another one' };
  const wrong = await send(agent, 'put', '/me/password', passwords).expect(401);
  expect(failure(wrong).fields).toHaveProperty('currentPassword');
  const right = { ...passwords, currentPassword: ana.password };
  await send(agent, 'put', '/me/password', right).expect(204);
  expect(await currentUser(agent)).not.toBeNull();
  expect(await currentUser(other)).toBeNull();
  await send(other, 'post', '/auth/sign-in', credentials).expect(401);
  await send(other, 'post', '/auth/sign-in', {
    email: ana.email,
    password: 'another one',
  }).expect(200);
});

test('deleting the account needs the password and removes everything', async () => {
  const agent = await register();
  await send(agent, 'post', '/discoveries').expect(200);
  await send(agent, 'delete', '/me', { password: 'wrong' }).expect(401);
  await send(agent, 'delete', '/me', { password: ana.password }).expect(204);
  expect(await currentUser(agent)).toBeNull();
  const { rows } = await pool.query(`select (select count(*) from users) as users,
    (select count(*) from collections) as collections,
    (select count(*) from discoveries) as discoveries`);
  expect(rows).toEqual([{ users: 0, collections: 0, discoveries: 0 }]);
});

test('a user gets every artist once, also after signing in again', async () => {
  const seen: number[] = [];
  const discover = async (agent: Agent) => {
    const response = await send(agent, 'post', '/discoveries').expect(200);
    seen.push(discoverySchema.parse(response.body).artist.id);
  };
  const guest = request.agent(app);
  await discover(guest);
  await send(guest, 'post', '/auth/register', ana).expect(201);
  // What was seen as a guest does not come again in the same visit.
  await discover(guest);
  await discover(guest);
  expect(new Set(seen).size).toBe(3);

  const other = request.agent(app);
  await send(other, 'post', '/auth/sign-in', credentials).expect(200);
  await discover(other);
  expect(seen[3]).toBe(seen[0]);
  await discover(other);
  expect(seen[4]).toBe(seen[1]);
});

test('the history says how the user reached an artist', async () => {
  const agent = await register();
  const [first] = artistIds;
  await agent.get(`/api/artists/${first}`).expect(200);
  await agent.get(`/api/artists/${first}?via=collection`).expect(200);
  await agent.get(`/api/artists/${first}?via=random`).expect(400);
  await send(agent, 'post', '/discoveries', { filters: { country: 'ML' } }).expect(200);
  const { rows } = await pool.query<{ via: string }>('select via from discoveries order by id');
  expect(rows.map((row) => row.via)).toEqual(['link', 'collection', 'country']);
});

test('a user fills, renames and deletes a collection', async () => {
  const agent = await register();
  const [one, two, three, hidden] = artistIds;
  const id = await createCollection(agent, ' Night drive ');
  await createCollection(agent, 'autumn');
  for (const artist of [one, two, three]) {
    await send(agent, 'put', `/collections/${id}/artists/${artist}`).expect(200);
  }
  // Adding an artist again changes nothing.
  await send(agent, 'put', `/collections/${id}/artists/${one}`).expect(200);
  await send(agent, 'put', `/collections/${id}/artists/${hidden}`).expect(404);
  expect(await listed(agent)).toMatchObject([
    { name: 'Favourites' },
    { name: 'autumn' },
    {
      name: 'Night drive',
      artistIds: [three, two, one],
      covers: [`https://example.test/${two}.jpg`, 'https://example.test/one.jpg'],
    },
  ]);

  await send(agent, 'delete', `/collections/${id}/artists/${two}`).expect(204);
  await send(agent, 'patch', `/collections/${id}`, { name: 'Day drive' }).expect(204);
  const details = await agent.get(`/api/collections/${id}`).expect(200);
  expect(collectionDetailsSchema.parse(details.body)).toEqual({
    id,
    name: 'Day drive',
    isFavourites: false,
    artists: [
      { id: three, name: 'Three', country: { code: 'JP', name: 'Japan' }, pictureUrl: null },
      {
        id: one,
        name: 'One',
        country: { code: 'HR', name: 'Croatia' },
        pictureUrl: 'https://example.test/one.jpg',
      },
    ],
  });

  const taken = await send(agent, 'patch', `/collections/${id}`, { name: 'AUTUMN' }).expect(409);
  expect(failure(taken)).toMatchObject({ code: 'NAME_TAKEN', fields: { name: expect.stringContaining('already') as string } });
  await send(agent, 'post', '/collections', { name: 'favourites' }).expect(409);
  await send(agent, 'post', '/collections', { name: '' }).expect(400);
  await send(agent, 'delete', `/collections/${id}`).expect(204);
  await agent.get(`/api/collections/${id}`).expect(404);
});

test('an artist that is hidden later disappears from the collections', async () => {
  const agent = await register();
  const [favourites] = await listed(agent);
  await send(agent, 'put', `/collections/${favourites!.id}/artists/${artistIds[0]}`).expect(200);
  await pool.query(`update artists set status = 'hidden' where id = $1`, [artistIds[0]]);
  try {
    expect((await listed(agent))[0]).toMatchObject({ artistIds: [], covers: [] });
  } finally {
    await pool.query(`update artists set status = 'published' where id = $1`, [artistIds[0]]);
  }
});

test('favourites cannot be renamed or deleted', async () => {
  const agent = await register();
  const path = `/collections/${(await listed(agent))[0]!.id}`;
  expect(code(await send(agent, 'patch', path, { name: 'Mine' }).expect(403))).toBe('FORBIDDEN');
  expect(code(await send(agent, 'delete', path).expect(403))).toBe('FORBIDDEN');
  expect(await listed(agent)).toMatchObject([{ name: 'Favourites' }]);
});

test('a collection of someone else looks as if it did not exist', async () => {
  const owner = await register();
  const id = await createCollection(owner, 'Private');
  const other = await register({ email: 'other@example.test' });
  const path = `/collections/${id}`;
  const answers = [
    await other.get(`/api${path}`),
    await send(other, 'patch', path, { name: 'Mine now' }),
    await send(other, 'delete', path),
    await send(other, 'put', `${path}/artists/${artistIds[0]}`),
    await send(other, 'delete', `${path}/artists/${artistIds[0]}`),
  ];
  expect(answers.map(code)).toEqual(Array(5).fill('NOT_FOUND'));
  expect((await listed(owner))[1]).toMatchObject({ name: 'Private', artistIds: [] });
});

test('guests cannot save, and requests from other sites are refused', async () => {
  const guest = request.agent(app);
  const answers = [
    await guest.get('/api/collections'),
    await send(guest, 'post', '/collections', { name: 'Mine' }),
    await send(guest, 'patch', '/me', { displayName: 'X' }),
    await send(guest, 'put', '/me/password', {}),
    await send(guest, 'delete', '/me', {}),
  ];
  expect(answers.map(code)).toEqual(Array(5).fill('NOT_SIGNED_IN'));
  const agent = await register();
  await agent
    .delete('/api/me')
    .set('Origin', 'https://evil.test')
    .send({ password: ana.password })
    .expect(403);
});
