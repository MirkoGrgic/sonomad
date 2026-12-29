import { expect, test } from 'vitest';
import { buildGeography, loadGeography } from './geographyData.ts';

const geography = loadGeography();
const country = (code: string) => geography.countries.find((item) => item.code === code);

test('has 16 main regions with different colours and 6 extra regions', () => {
  const main = geography.regions.filter((region) => region.kind === 'main');
  expect(new Set(main.map((region) => region.color)).size).toBe(16);
  expect(geography.regions).toHaveLength(22);
});

test('has every inhabited country and territory', () => {
  expect(geography.countries).toHaveLength(242);
  expect(new Set(geography.countries.map((item) => item.name)).size).toBe(242);
  expect(geography.countries.filter((item) => item.numericCode === null)).toEqual([]);
});

test('joins Kosovo to Serbia and Taiwan to China, and keeps the agreed separate scenes', () => {
  expect(geography.overrides).toEqual([
    { sourceCode: 'XK', targetCountryCode: 'RS' },
    { sourceCode: 'TW', targetCountryCode: 'CN' },
  ]);
  for (const code of ['PS', 'EH', 'PR', 'GL', 'FO']) expect(country(code)).toBeDefined();
});

test('places Central America and the Caribbean in North America', () => {
  expect(country('PA')?.continent).toBe('North America');
  expect(country('JM')?.continent).toBe('North America');
  expect(country('BR')?.continent).toBe('South America');
});

const region = {
  slug: 'a',
  name: 'A',
  kind: 'main',
  color: '#000000',
  countries: ['HR'],
};

test.each([
  ['a country in two main regions', { regions: [region, { ...region, slug: 'b' }], overrides: {} }],
  ['an unknown country', { regions: [{ ...region, countries: ['ZZ'] }], overrides: {} }],
  [
    'an extra region with a country that is not in a main one',
    {
      regions: [region, { ...region, slug: 'b', kind: 'extra', color: null, countries: ['RS'] }],
      overrides: {},
    },
  ],
  ['an override to an unknown country', { regions: [region], overrides: { XK: 'RS' } }],
  ['a main region without a colour', { regions: [{ ...region, color: null }], overrides: {} }],
])('rejects %s', (_name, seed) => {
  expect(() => buildGeography(seed)).toThrow();
});
