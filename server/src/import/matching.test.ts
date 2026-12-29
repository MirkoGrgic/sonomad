import { expect, test } from 'vitest';
import type { ProviderCandidate } from '../providers/AudioProvider.ts';
import { matchByName, type NamedArtist } from './matching.ts';
import { resolveFormerCountry } from './originRules.ts';

const candidate = (name: string, genre: string | null = null): ProviderCandidate => ({
  externalId: name,
  name,
  url: null,
  pictureUrl: null,
  genre,
});
const artist = (names: string[], unique = names, genres: number[] = []): NamedArtist => ({
  names: new Set(names),
  uniqueNames: new Set(unique),
  mainGenreIds: new Set(genres),
});

test('accepts the only equal name, in any spelling', () => {
  const match = matchByName(artist(['darkwooddub']), [candidate('Darkwood  DUB'), candidate('TBF')]);
  expect(match).toMatchObject({ result: 'matched', candidate: { name: 'Darkwood  DUB' } });
});

test('accepts an alias in another script', () => {
  expect(matchByName(artist(['kino', 'кино']), [candidate('КИНО')]).result).toBe('matched');
});

test('leaves several equal names to an administrator', () => {
  const match = matchByName(artist(['jinx']), [candidate('Jinx'), candidate('JINX')]);
  expect(match.result).toBe('ambiguous');
});

test('leaves a name shared by several MusicBrainz artists to an administrator', () => {
  expect(matchByName(artist(['jinx'], []), [candidate('Jinx')]).result).toBe('ambiguous');
});

test('finds nothing when no name is equal', () => {
  expect(matchByName(artist(['jinx']), [candidate('Jinxed')]).result).toBe('none');
});

test('compares the genre when the provider gives one', () => {
  const toMain = (genre: string) => ({ Rock: 1, Pop: 2 })[genre];
  const match = (genres: number[], genre: string) =>
    matchByName(artist(['a'], ['a'], genres), [candidate('A', genre)], toMain).result;
  expect(match([1], 'Rock')).toBe('matched');
  expect(match([1], 'Pop')).toBe('ambiguous');
  expect(match([1], 'Unknown')).toBe('ambiguous');
  expect(match([], 'Pop')).toBe('matched');
});

const split = { city: 'Split', wikidataId: 'Q1663', countryCode: 'HR' };

test('a former country is resolved only when both sources name the same city', () => {
  expect(resolveFormerCountry(split, split)).toEqual({ countryCode: 'HR', city: 'Split' });
  expect(resolveFormerCountry(split, { ...split, wikidataId: 'Q1435' })).toBeUndefined();
  expect(resolveFormerCountry(split, undefined)).toBeUndefined();
  expect(resolveFormerCountry(undefined, split)).toBeUndefined();
  expect(resolveFormerCountry({ ...split, countryCode: null }, split)).toBeUndefined();
});

test('cities without an ID are compared by name', () => {
  const byName = { city: 'SPLIT', wikidataId: null, countryCode: null };
  expect(resolveFormerCountry(split, byName)).toEqual({ countryCode: 'HR', city: 'Split' });
});
