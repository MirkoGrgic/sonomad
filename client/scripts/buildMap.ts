/**
 * Prepares the shapes of the countries from `world-atlas` for the globe. Run it again only after
 * a change of this file or of the package:
 * `npm run build:map -w client`. The result is stored in the repository.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import polygonClipping, { type MultiPolygon as Shape } from 'polygon-clipping';
import { feature, quantize } from 'topojson-client';
import { topology } from 'topojson-server';
import type { GeometryCollection, Topology } from 'topojson-specification';

interface Country {
  cca2: string;
  ccn3: string;
  latlng: [number, number];
}

const require = createRequire(import.meta.url);
const atlas = JSON.parse(
  readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'),
) as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const countries = require('world-countries') as Country[];
const { features } = feature(atlas, atlas.objects.countries) as FeatureCollection<
  Polygon | MultiPolygon,
  { name: string }
>;

/** Shapes without their own scene, by the name in the file. */
const joined: Record<string, string> = {
  Kosovo: 'RS',
  Taiwan: 'CN',
  'N. Cyprus': 'CY',
  Somaliland: 'SO',
};
const crimea: [number, number] = [34.1, 44.95];
/** The border between Morocco and Western Sahara. */
const SAHARA_LATITUDE = 27 + 40 / 60;
const southOfMorocco: Shape = [
  [
    [
      [-20, 15],
      [0, 15],
      [0, SAHARA_LATITUDE],
      [-20, SAHARA_LATITUDE],
      [-20, 15],
    ],
  ],
];

/** Countries whose shape is put together from parts of several ones. */
const merged = new Set([...Object.values(joined), 'UA', 'EH', 'MA']);

const codes = new Map(countries.map((country) => [country.ccn3, country.cca2]));
const shapes = new Map<string, Shape[]>();
const add = (code: string, shape: Shape) => {
  if (shape.length > 0) shapes.set(code, [...(shapes.get(code) ?? []), shape]);
};
/** Territories that the file draws as a part of another country, for example French Guiana. */
const territories = countries.filter(
  (country) => !features.some((item) => String(item.id) === country.ccn3) && country.cca2 !== 'XK',
);

for (const { id, geometry, properties } of features) {
  const polygons = (
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  ) as Shape;
  const code = joined[properties.name] ?? codes.get(String(id)) ?? '';

  if (code === 'MA') {
    add('MA', polygonClipping.difference(polygons, southOfMorocco));
    add('EH', polygonClipping.intersection(polygons, southOfMorocco));
    continue;
  }
  for (const polygon of polygons) {
    const territory = territories.find(({ latlng: [lat, lng] }) => contains(polygon, [lng, lat]));
    if (territory) add(territory.cca2, [polygon]);
    else if (code === 'RU' && contains(polygon, crimea)) add('UA', [polygon]);
    else add(code, [polygon]);
  }
}

/** Every part of a shape is drawn separately, so islets that are hard to see cost a lot of time. */
const MIN_SIZE = 0.35;
for (const [code, parts] of shapes) {
  const polygons = parts.flat();
  const largest = polygons.reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a));
  // Countries of small islands keep all of them.
  if (sizeOf(largest) < 3) continue;
  shapes.set(code, [polygons.filter((polygon) => sizeOf(polygon) >= MIN_SIZE)]);
}

const result: FeatureCollection<MultiPolygon> = {
  type: 'FeatureCollection',
  features: [...shapes].map(([code, [first, ...others]]) => ({
    type: 'Feature',
    // Shapes without a code are not in the catalogue, for example Antarctica.
    ...(code ? { id: code } : {}),
    properties: {},
    geometry: {
      type: 'MultiPolygon',
      // Only shapes from different countries are merged. Those that cross the date line or contain a
      // pole must stay as they are.
      coordinates: merged.has(code)
        ? wind(polygonClipping.union(first!, ...others))
        : [first!, ...others].flat(),
    },
  })),
};
const map = topology({ countries: result }) as Topology<{ countries: GeometryCollection<object> }>;
const output = new URL('../src/features/globe/countries.json', import.meta.url);
writeFileSync(output, `${JSON.stringify(quantize(withSimpleOutlines(map), 1e5))}\n`);
const parts = result.features.flatMap((item) => item.geometry.coordinates);
console.log(`${result.features.length} shapes with ${parts.length} parts`);

/**
 * The globe library needs seconds for detailed shapes that cross the date line or contain a pole.
 * Their outlines get fewer points. Neighbours share the lines, so no gaps appear.
 */
function withSimpleOutlines<T extends Topology>(map: T): T {
  const detailed = ['RU', 'AQ'];
  const { geometries } = map.objects.countries as GeometryCollection;
  const lines = geometries
    .filter((item) => detailed.includes(String(item.id)))
    .flatMap((item) => ('arcs' in item ? (item.arcs as number[][][]).flat(2) : []));
  // A negative number means that the line is used in the opposite direction.
  const used = new Set(lines.map((line) => (line < 0 ? ~line : line)));
  return { ...map, arcs: map.arcs.map((arc, i) => (used.has(i) ? simplify(arc) : arc)) };
}

/** The algorithm of Douglas and Peucker: leaves out points that are close to the line. */
function simplify(points: Topology['arcs'][number]): Topology['arcs'][number] {
  const TOLERANCE = 0.07;
  const [first, last] = [points[0]!, points.at(-1)!];
  let farthest = 0;
  let index = 0;
  points.forEach((point, i) => {
    const distance = distanceToLine(point, first, last);
    if (distance > farthest) [farthest, index] = [distance, i];
  });
  if (farthest <= TOLERANCE) return points.length > 2 ? [first, last] : points;
  return [...simplify(points.slice(0, index + 1)).slice(0, -1), ...simplify(points.slice(index))];
}

/** In degrees of latitude, so a point near the pole does not seem far from others. */
function distanceToLine([x, y]: number[], [x1, y1]: number[], [x2, y2]: number[]): number {
  const narrow = Math.cos((y! * Math.PI) / 180);
  const [dx, dy] = [(x2! - x1!) * narrow, y2! - y1!];
  const [px, py] = [(x! - x1!) * narrow, y! - y1!];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, (px * dx + py * dy) / length));
  return Math.hypot(px - t * dx, py - t * dy);
}

/** The longer side in degrees. */
function sizeOf([ring]: Shape[number]): number {
  const [lngs, lats] = [0, 1].map((axis) => ring!.map((point) => point[axis]!));
  return Math.max(
    Math.max(...lngs!) - Math.min(...lngs!),
    Math.max(...lats!) - Math.min(...lats!),
  );
}

/** The globe library expects clockwise outer rings and the opposite for holes. */
function wind(shape: Shape): Shape {
  return shape.map((polygon) =>
    polygon.map((ring, index) => {
      const area = ring.reduce((sum, [x, y], i) => {
        const [x2, y2] = ring[(i + 1) % ring.length]!;
        return sum + x * y2 - x2 * y;
      }, 0);
      return area < 0 === (index === 0) ? ring : ring.toReversed();
    }),
  );
}

function contains(polygon: Shape[number], [x, y]: [number, number]): boolean {
  let inside = false;
  const ring = polygon[0]!;
  ring.forEach(([x1, y1], index) => {
    const [x2, y2] = ring.at(index - 1)!;
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
  });
  return inside;
}
