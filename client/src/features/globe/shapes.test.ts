import { expect, test } from 'vitest';
import { radiusOf, shapes } from './shapes.ts';

function countryAt(lng: number, lat: number): string {
  const found = shapes.find((shape) =>
    shape.geometry.coordinates.some(([outer]) => {
      let inside = false;
      outer!.forEach(([x1, y1], index) => {
        const [x2, y2] = outer!.at(index - 1)!;
        if (y1! > lat !== y2! > lat && lng < ((x2! - x1!) * (lat - y1!)) / (y2! - y1!) + x1!) {
          inside = !inside;
        }
      });
      return inside;
    }),
  );
  return String(found?.id);
}

test.each([
  ['Pristina', 21.16, 42.66, 'RS'],
  ['Taipei', 121.5, 25, 'CN'],
  ['Simferopol', 34.1, 44.95, 'UA'],
  ['Laayoune', -13.1, 27.1, 'EH'],
  ['Kyrenia', 33.3, 35.3, 'CY'],
  ['Hargeisa', 44.06, 9.56, 'SO'],
  ['Cayenne', -53, 4, 'GF'],
  ['San Juan', -66.1, 18.4, 'PR'],
])('%s is drawn as a part of the expected country', (_name, lng, lat, code) => {
  expect(countryAt(lng, lat)).toBe(code);
});

test('shapes that are slow to draw have few points', () => {
  for (const code of ['RU', 'AQ']) {
    const { geometry } = shapes.find((shape) => shape.id === code)!;
    const sizes = geometry.coordinates.map((rings) => rings.flat().length);
    expect(Math.max(...sizes)).toBeLessThan(2000);
  }
});

test('knows the size of a country, and of one without a shape', () => {
  expect(radiusOf('MN')).toBeGreaterThan(radiusOf('JM'));
  expect(radiusOf('TV')).toBe(0);
});
