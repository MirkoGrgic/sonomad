import { expect, test } from 'vitest';
import { normaliseName } from './normaliseName.ts';

test.each([
  ['Đorđe Balašević', 'dordebalasevic'],
  ['AC/DC', 'acdc'],
  ['  Sigur   Rós ', 'sigurros'],
  ['Ｂｊöｒｋ', 'bjork'],
  ['Кино', 'кино'],
  ['!!!', '!!!'],
])('normalises %s', (name, expected) => {
  expect(normaliseName(name)).toBe(expected);
});

test('keeps vowel signs, so that different names stay different', () => {
  expect(normaliseName('किशोर')).not.toBe(normaliseName('कशर'));
  expect(normaliseName('が')).not.toBe(normaliseName('か'));
});
