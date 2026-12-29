import type { RuleType } from '@sonomad/shared';
import { expect, test } from 'vitest';
import { type Activity, progressOf } from './progress.ts';

const country = (region: string, isVisited: boolean, hasArtists = true) => ({
  continent: region === 'west-africa' ? 'Africa' : 'Europe',
  regions: [region, 'coast'],
  isVisited,
  hasArtists,
});
const nothing: Activity = {
  countries: [
    country('balkans', true),
    country('balkans', true),
    country('balkans', false),
    country('balkans', false, false),
    country('west-africa', true),
  ],
  listens: 0,
  mainGenres: 0,
  subgenres: 0,
  regionalGenres: 0,
  genreCountries: 0,
  smallestScene: null,
  longestHaulKm: 0,
  similarChain: 0,
  collectionCountries: 0,
};
const measure = (
  ruleType: RuleType,
  amount: number,
  activity: Partial<Activity> = {},
  place: { region?: string; continent?: string } = {},
) => progressOf({ ruleType, amount, region: null, continent: null, ...place }, { ...nothing, ...activity });

test.each<[RuleType, keyof Activity]>([
  ['main_genres_heard', 'mainGenres'],
  ['subgenres_heard', 'subgenres'],
  ['regional_genres_heard', 'regionalGenres'],
  ['genre_countries', 'genreCountries'],
  ['listens_total', 'listens'],
  ['similar_chain', 'similarChain'],
  ['collection_countries', 'collectionCountries'],
])('%s counts up to the needed number', (rule, value) => {
  expect(measure(rule, 5, { [value]: 3 })).toEqual({ progress: 3, needed: 5 });
  expect(measure(rule, 5, { [value]: 8 })).toEqual({ progress: 5, needed: 5 });
});

test('countries are counted everywhere, in a region and on a continent', () => {
  expect(measure('countries_visited', 5)).toEqual({ progress: 3, needed: 5 });
  expect(measure('region_countries', 3, {}, { region: 'balkans' })).toEqual({
    progress: 2,
    needed: 3,
  });
  // An extra region works like a main one.
  expect(measure('region_countries', 3, {}, { region: 'coast' }).progress).toBe(3);
  expect(measure('continent_countries', 1, {}, { continent: 'Africa' })).toEqual({
    progress: 1,
    needed: 1,
  });
});

test('a region never needs more countries than there are, and an empty one is not completed', () => {
  expect(measure('region_countries', 10, {}, { region: 'balkans' }).needed).toBe(3);
  expect(measure('region_countries', 10, {}, { region: 'deleted' })).toEqual({
    progress: 0,
    needed: 1,
  });
});

test('a small scene has at most the given number of artists', () => {
  expect(measure('small_scene', 1)).toEqual({ progress: 0, needed: 1 });
  expect(measure('small_scene', 1, { smallestScene: 2 }).progress).toBe(0);
  expect(measure('small_scene', 1, { smallestScene: 1 }).progress).toBe(1);
});

test('a distance is not rounded up', () => {
  expect(measure('long_haul', 18_000, { longestHaulKm: 17_999.9 }).progress).toBe(17_999);
});
