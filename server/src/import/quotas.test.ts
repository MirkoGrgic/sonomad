import { expect, test } from 'vitest';
import { divideQuota } from './quotas.ts';

const divide = (sizes: Record<string, number>, limit: number) =>
  Object.fromEntries(divideQuota(new Map(Object.entries(sizes)), limit));

test('keeps everything when there is enough space', () => {
  expect(divide({ rock: 300, folk: 5 }, 500)).toEqual({ rock: 300, folk: 5 });
});

test('divides in proportion, with at least 10 places or the full size', () => {
  const quotas = divide({ rock: 6000, pop: 3000, jazz: 30, folk: 4 }, 500);
  expect(quotas.folk).toBe(4);
  expect(quotas.jazz).toBe(10);
  expect(quotas.rock! / quotas.pop!).toBeCloseTo(2, 1);
  expect(Object.values(quotas).reduce((a, b) => a + b)).toBe(500);
});

test('uses every place exactly once for many uneven groups', () => {
  const sizes = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`g${i}`, 7 * i * i + 3]));
  const quotas = divide(sizes, 500);
  expect(Object.values(quotas).reduce((a, b) => a + b)).toBe(500);
  for (const [group, quota] of Object.entries(quotas)) {
    expect(quota).toBeLessThanOrEqual(sizes[group]!);
    expect(quota).toBeGreaterThanOrEqual(Math.min(10, sizes[group]!));
  }
});
