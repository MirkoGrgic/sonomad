import { contrastOnRegion, regionColorChangeSchema } from '@sonomad/shared';
import { expect, test } from 'vitest';
import { loadGeography } from './geographyData.ts';

test('the text can be read on the colour of every region', () => {
  const colors = loadGeography().regions.flatMap(({ color }) => color ?? []);
  expect(colors).toHaveLength(16);
  for (const color of colors) expect(contrastOnRegion(color), color).toBeGreaterThanOrEqual(4.5);
  expect(regionColorChangeSchema.safeParse({ color: 'red' }).success).toBe(false);
});
