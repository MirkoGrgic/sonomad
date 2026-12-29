import { errorResponseSchema, mapResponseSchema } from '@sonomad/shared';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { createApp } from '../src/app.ts';
import { loadGeography } from '../src/db/geographyData.ts';
import { createPool } from '../src/db/pool.ts';
import { seedGeography } from '../src/db/seed.ts';

const logger = pino({ level: 'silent' });
const pool = createPool(inject('databaseUrl'));
const config = { CLIENT_ORIGIN: 'http://localhost:5173', SESSION_SECRET: 'x'.repeat(32) };
const app = createApp({ pool, logger, config, providers: [] });

beforeAll(async () => {
  await pool.query('truncate regions, countries, artists cascade');
  await seedGeography(pool, loadGeography());
});
afterAll(() => pool.end());

test('GET /api/map returns every country with its region', async () => {
  const response = await request(app).get('/api/map').expect(200);
  const { countries } = mapResponseSchema.parse(response.body);

  expect(countries).toHaveLength(242);
  expect(countries.find((country) => country.code === 'HR')).toEqual({
    code: 'HR',
    numericCode: '191',
    name: 'Croatia',
    latitude: 45.16667,
    longitude: 15.5,
    region: { slug: 'balkans', name: 'Balkans', color: '#E8607C' },
    artistCount: 0,
  });
});

test('GET /api/map counts only published artists', async () => {
  await pool.query(
    `insert into artists (name, sort_name, country_code, status) values
       ('A', 'A', 'ML', 'published'), ('B', 'B', 'ML', 'published'),
       ('C', 'C', 'ML', 'hidden'), ('D', 'D', 'HR', 'pending')`,
  );
  const response = await request(app).get('/api/map').expect(200);
  const { countries } = mapResponseSchema.parse(response.body);
  const counts = countries.filter((country) => country.artistCount > 0);
  expect(counts.map((country) => [country.code, country.artistCount])).toEqual([['ML', 2]]);
});

test('an unknown address returns NOT_FOUND in the error format', async () => {
  const response = await request(app).get('/api/nothing').expect(404);
  expect(errorResponseSchema.parse(response.body).error.code).toBe('NOT_FOUND');
});

test('a body that is not JSON returns VALIDATION_ERROR', async () => {
  const response = await request(app)
    .post('/api/map')
    .set('Origin', config.CLIENT_ORIGIN)
    .set('Content-Type', 'application/json')
    .send('{')
    .expect(400);
  expect(errorResponseSchema.parse(response.body).error.code).toBe('VALIDATION_ERROR');
});

test('an unexpected error does not reveal details', async () => {
  const closed = createPool(inject('databaseUrl'));
  await closed.end();
  const response = await request(createApp({ pool: closed, logger, config, providers: [] })).get('/api/map').expect(500);
  expect(response.body).toEqual({
    error: { code: 'INTERNAL', message: 'Something went wrong. Try again.' },
  });
});
