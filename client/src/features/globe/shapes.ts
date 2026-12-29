import type { Feature, FeatureCollection, MultiPolygon } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import file from './countries.json';

const topology = file as unknown as Topology<{ countries: GeometryCollection }>;

/** The ID is the country code. Places outside the catalogue have none. */
export type CountryShape = Feature<MultiPolygon>;

export const shapes = (
  feature(topology, topology.objects.countries) as FeatureCollection<MultiPolygon>
).features;

const RADIANS = Math.PI / 180;

/** Half of the height of the largest part of a country in degrees, or 0 for a point. */
export function radiusOf(code: string): number {
  const shape = shapes.find((item) => item.id === code);
  if (!shape) return 0;
  const sizes = shape.geometry.coordinates.map(([outer]) => {
    const lngs = outer!.map(([lng]) => lng!);
    const lats = outer!.map(([, lat]) => lat!);
    const [south, north] = [Math.min(...lats), Math.max(...lats)];
    const width = (Math.max(...lngs) - Math.min(...lngs)) * Math.cos(((south + north) / 2) * RADIANS);
    return Math.max(width, north - south) / 2;
  });
  return Math.max(...sizes);
}
