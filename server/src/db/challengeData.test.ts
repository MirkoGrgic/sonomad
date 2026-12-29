import { artworkKeys, challengeRuleSchema, continents, neutralArtworks } from '@sonomad/shared';
import { expect, test } from 'vitest';
import { loadChallenges } from './challengeData.ts';
import { loadGeography } from './geographyData.ts';

const challenges = loadChallenges();

test('there are 50 badges with different names, and none looks like another', () => {
  expect(challenges).toHaveLength(50);
  for (const key of ['slug', 'title'] as const) {
    expect(new Set(challenges.map((challenge) => challenge[key])).size).toBe(50);
  }
  expect(new Set(challenges.map(({ artwork, metal }) => `${artwork} ${metal}`)).size).toBe(50);
});

test('every drawing is used, except the neutral ones', () => {
  const used = new Set(challenges.map(({ artwork }) => artwork));
  expect(artworkKeys.filter((key) => !used.has(key))).toEqual(neutralArtworks);
});

test('every main region and every continent has a badge', () => {
  const main = loadGeography().regions.filter(({ kind }) => kind === 'main');
  const values = (key: 'region' | 'continent') =>
    challenges.flatMap((challenge) => challenge[key] ?? []).sort();
  expect(values('region')).toEqual(main.map(({ slug }) => slug).sort());
  expect(values('continent')).toEqual([...continents].sort());
});

test('all conditions follow the rules of the administration', () => {
  for (const { rule: ruleType, amount, region, continent } of challenges) {
    expect(challengeRuleSchema.safeParse({ ruleType, amount, region, continent }).success).toBe(true);
  }
});
