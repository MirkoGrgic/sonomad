import { expect, test } from 'vitest';
import { chooseSimilar, genreScore, placeScore, type SimilarCandidate } from './similarity.ts';

const candidate = (change: Partial<SimilarCandidate> = {}): SimilarCandidate => ({
  id: 1,
  sharedSubgenres: 0,
  allSubgenres: 0,
  sameCountry: false,
  sameRegion: false,
  sharedExtraRegion: false,
  sameContinent: false,
  ...change,
});

test('the first rule about the place applies', () => {
  const near = { sameRegion: true, sharedExtraRegion: true, sameContinent: true };
  expect(placeScore(candidate({ sameCountry: true, ...near }))).toBe(0.4);
  expect(placeScore(candidate(near))).toBe(1);
  expect(placeScore(candidate({ ...near, sameRegion: false }))).toBe(0.8);
  expect(placeScore(candidate({ sameContinent: true }))).toBe(0.5);
  expect(placeScore(candidate())).toBe(0.1);
});

test('shared subgenres raise the score of the genre from 0.5 to 1', () => {
  expect(genreScore(candidate())).toBe(0.5);
  expect(genreScore(candidate({ sharedSubgenres: 1, allSubgenres: 4 }))).toBe(0.625);
  expect(genreScore(candidate({ sharedSubgenres: 2, allSubgenres: 2 }))).toBe(1);
});

test('chooses only among the 20 best, and more often those with a higher score', () => {
  const best = Array.from({ length: 20 }, (_, id) =>
    candidate({ id, sameRegion: true, sharedSubgenres: id === 0 ? 1 : 0, allSubgenres: 1 }),
  );
  const rest = Array.from({ length: 50 }, (_, id) => candidate({ id: id + 100 }));
  const counts = new Map<number, number>();
  for (let i = 0; i < 20_000; i += 1) {
    const id = chooseSimilar([...rest, ...best], true, Math.random);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  expect(Math.max(...counts.keys())).toBeLessThan(20);
  // 1 against 0.675 for each of the others.
  expect(counts.get(0)! / 20_000).toBeCloseTo(1 / (1 + 19 * 0.675), 1);
  expect(counts.get(0)!).toBeGreaterThan(counts.get(1)!);
});

test('artists with the same score all have a chance', () => {
  const equal = Array.from({ length: 60 }, (_, id) => candidate({ id }));
  const chosen = new Set<number>();
  for (let i = 0; i < 3000; i += 1) chosen.add(chooseSimilar(equal, true, Math.random));
  expect(chosen.size).toBe(60);
});

test('without a genre only the place counts', () => {
  const chosen = chooseSimilar(
    [candidate({ id: 1, sameCountry: true }), candidate({ id: 2, sameRegion: true })],
    false,
    () => 0.5,
  );
  // 0.4 of 1.4 belong to the first one, and half is beyond it.
  expect(chosen).toBe(2);
});
