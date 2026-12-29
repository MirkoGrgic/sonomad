import { expect, test } from 'vitest';
import { loadConfig, loadDatabaseUrl } from './config.ts';

const valid = {
  DATABASE_URL: 'postgres://sonomad:secret@localhost:5432/sonomad',
  SESSION_SECRET: 'x'.repeat(32),
};

test('fills in the defaults', () => {
  expect(loadConfig(valid)).toMatchObject({
    API_PORT: 3000,
    CLIENT_ORIGIN: 'http://localhost:5173',
    AUDIO_PROVIDERS: ['deezer', 'itunes'],
  });
});

test('names every wrong variable and does not print its value', () => {
  const load = () => loadConfig({ DATABASE_URL: '', SESSION_SECRET: 'short-secret' });
  expect(load).toThrow(/DATABASE_URL: is missing/);
  expect(load).toThrow(/SESSION_SECRET: must have at least 32 characters/);
  expect(load).not.toThrow(/short-secret/);
});

test('accepts one audio provider and rejects unknown or repeated ones', () => {
  expect(loadConfig({ ...valid, AUDIO_PROVIDERS: 'itunes' }).AUDIO_PROVIDERS).toEqual(['itunes']);
  expect(() => loadConfig({ ...valid, AUDIO_PROVIDERS: 'spotify' })).toThrow(/AUDIO_PROVIDERS/);
  expect(() => loadConfig({ ...valid, AUDIO_PROVIDERS: 'itunes,itunes' })).toThrow(/repeat/);
});

test('database commands need only the database address', () => {
  expect(loadDatabaseUrl({ DATABASE_URL: valid.DATABASE_URL })).toBe(valid.DATABASE_URL);
});
