import { expect, test } from 'vitest';
import { altitudeFor, TURN_END, viewAt, ZOOM_END, ZOOM_START } from './travel.ts';

const from = { lat: 0, lng: 170, altitude: 1.5 };
const to = { lat: 0, lng: -170, altitude: 0.7 };

test('starts at the current view and ends at the country', () => {
  expect(viewAt(from, to, 300, 300)).toMatchObject({ lng: 170, altitude: 1.5 });
  expect(viewAt(from, to, 300, ZOOM_END)).toEqual(to);
});

test('turns before it zooms', () => {
  expect(viewAt(from, to, 0, ZOOM_START).altitude).toBe(1.5);
  expect(viewAt(from, to, 0, TURN_END).lng).toBe(-170);
  expect(viewAt(from, to, 0, TURN_END).altitude).toBeGreaterThan(0.7);
});

test('takes the shorter way across the date line', () => {
  expect(Math.abs(viewAt(from, to, 0, TURN_END / 2).lng)).toBeCloseTo(180);
});

test('the globe is farther away on a narrow screen', () => {
  const wide = altitudeFor(0.95, 1600, 900, 50);
  expect(altitudeFor(0.95, 450, 900, 50)).toBeGreaterThan(wide);
  expect(altitudeFor(0.6, 1600, 900, 50)).toBeGreaterThan(wide);
});
