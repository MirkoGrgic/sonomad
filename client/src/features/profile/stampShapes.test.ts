import { expect, test } from 'vitest';
import { nameLines, stampSlugs } from './stampShapes.ts';

test('there is a stamp for each of the 16 main regions', () => {
  expect(stampSlugs).toHaveLength(16);
});

test('short names have one line, and long ones are broken between words', () => {
  expect(nameLines('Croatia', 86)).toEqual({ size: 21, lines: ['Croatia'] });
  expect(nameLines('Bosnia and Herzegovina', 86).lines).toEqual(['Bosnia and', 'Herzegovina']);
  const { lines, size } = nameLines('South Georgia and the South Sandwich Islands', 86);
  expect(lines.join(' ')).toBe('South Georgia and the South Sandwich Islands');
  expect(lines.length).toBeLessThanOrEqual(4);
  expect(size).toBeGreaterThanOrEqual(10);
});
