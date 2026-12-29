import { expect, test } from 'vitest';
import { chooseCountry, chooseOne, chooseWeighted, type CountryScene, longestAgo } from './selection.ts';

/** A small fixed generator (mulberry32). */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simulate(scenes: CountryScene[], share: number | undefined, runs: number) {
  const random = createRandom(1);
  const counts = new Map(scenes.map((scene) => [scene.code, 0]));
  for (let run = 0; run < runs; run += 1) {
    const code = chooseCountry(scenes, share, random);
    counts.set(code, counts.get(code)! + 1);
  }
  return counts;
}

test('without a genre every country has the same chance', () => {
  const scenes = Array.from({ length: 50 }, (_, i) => ({ code: `C${i}`, total: i * 10 + 1, inGenre: 0 }));
  const expected = 10_000 / 50;
  let chiSquare = 0;
  for (const count of simulate(scenes, undefined, 10_000).values()) {
    chiSquare += (count - expected) ** 2 / expected;
  }
  // The 99.9th percentile for 49 degrees of freedom.
  expect(chiSquare).toBeLessThan(85.35);
});

test('with a genre, countries follow its share in the scene and not the number of artists', () => {
  const scenes = [
    { code: 'JM', total: 200, inGenre: 80 },
    { code: 'US', total: 5000, inGenre: 100 },
    { code: 'TV', total: 1, inGenre: 1 },
  ];
  const share = 181 / 5201;
  const weights = [
    (80 + 20 * share) / 220,
    (100 + 20 * share) / 5020,
    (1 + 20 * share) / 21,
  ];
  const sum = weights.reduce((all, weight) => all + weight);
  const counts = simulate(scenes, share, 10_000);
  scenes.forEach((scene, i) => {
    expect(counts.get(scene.code)! / 10_000).toBeCloseTo(weights[i]! / sum, 1.7);
  });
});

test('chooses by weight and accepts both ends of the generator', () => {
  const items = ['a', 'b'];
  expect(chooseOne(items, () => 0)).toBe('a');
  expect(chooseOne(items, () => 0.999999)).toBe('b');
  expect(chooseWeighted(items, (item) => (item === 'b' ? 1 : 0), () => 0)).toBe('b');
  expect(() => chooseOne([], () => 0)).toThrow();
});

test('artists seen longest ago are the oldest fifth, but at least one', () => {
  expect(longestAgo([5, 4, 3])).toEqual([5]);
  expect(longestAgo(Array.from({ length: 10 }, (_, i) => i))).toEqual([0, 1]);
});
