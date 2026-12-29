import { expect, test } from 'vitest';
import { generateDescription, openingSentences } from './sentences.ts';

const facts = { type: 'band', city: 'Zagreb', country: 'Croatia', beginYear: 1988 } as const;

test('builds a sentence from the known facts', () => {
  expect(generateDescription(facts)).toBe('Band from Zagreb, Croatia, formed in 1988.');
  expect(generateDescription({ ...facts, type: 'solo', city: null })).toBe(
    'Artist from Croatia born in 1988.',
  );
  expect(generateDescription({ ...facts, country: 'Gambia', beginYear: null })).toBe(
    'Band from Zagreb, the Gambia.',
  );
  expect(generateDescription({ ...facts, city: null, beginYear: null })).toBeNull();
});

test('keeps whole sentences within 300 characters', () => {
  const sentence = `${'word '.repeat(27)}end.`;
  expect(openingSentences(`${sentence} ${sentence} ${sentence}`)).toBe(`${sentence} ${sentence}`);
});

test('does not end a sentence at an abbreviation', () => {
  const text = 'J. J. Cale (b. 1938) was a musician from St. Louis.';
  expect(openingSentences(`${text} ${'x'.repeat(300)}`)).toBe(text);
});

test('removes the remains of a pronunciation', () => {
  expect(openingSentences('Kino ( ; Russian: Кино) was a band ().\n')).toBe(
    'Kino (Russian: Кино) was a band.',
  );
});

test('cuts one very long sentence at a word', () => {
  const text = openingSentences('word '.repeat(100))!;
  expect(text.length).toBeLessThanOrEqual(300);
  expect(text.endsWith('word…')).toBe(true);
});

test('returns nothing for an empty text', () => {
  expect(openingSentences('  ')).toBeNull();
});
