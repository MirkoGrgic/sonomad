import { z } from 'zod';

export const continents = [
  'Africa',
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Oceania',
] as const;

export type Continent = (typeof continents)[number];

export const countryCodeSchema = z.string().regex(/^[A-Z]{2}$/);
export const regionColorSchema = z.string().regex(/^#[0-9A-F]{6}$/);

export const mapCountrySchema = z.object({
  code: countryCodeSchema,
  /** Links the country to its shape in the map file. */
  numericCode: z
    .string()
    .regex(/^[0-9]{3}$/)
    .nullable(),
  name: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  region: z.object({ slug: z.string(), name: z.string(), color: regionColorSchema }),
  /** Number of published artists. */
  artistCount: z.number().int().nonnegative(),
});

export const mapResponseSchema = z.object({ countries: z.array(mapCountrySchema) });

export type MapCountry = z.infer<typeof mapCountrySchema>;
export type MapResponse = z.infer<typeof mapResponseSchema>;
