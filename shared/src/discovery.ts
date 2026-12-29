import { z } from 'zod';
import { continents, countryCodeSchema, regionColorSchema } from './geography.ts';

const slugSchema = z.string().min(1).max(100);
const idSchema = z.number().int().positive();

/** All filters are optional and have one value. Unknown filters are rejected. */
export const filtersSchema = z.strictObject({
  continent: z.enum(continents).optional(),
  /** A main or an extra region. */
  region: slugSchema.optional(),
  country: countryCodeSchema.optional(),
  genre: slugSchema.optional(),
  subgenre: slugSchema.optional(),
  type: z.enum(['solo', 'band']).optional(),
});

export const discoveryRequestSchema = z.strictObject({ filters: filtersSchema.default({}) });

export const similarRequestSchema = z.strictObject({ artistId: idSchema });

const filterOptionSchema = z.object({
  value: z.string(),
  name: z.string(),
  /** Number of artists after this value is chosen, together with the other active filters. */
  count: z.number().int().positive(),
});

/** For every filter, the values that lead to at least one artist. The most frequent come first. */
export const filterOptionsSchema = z.object({
  continent: z.array(filterOptionSchema),
  region: z.array(filterOptionSchema),
  country: z.array(filterOptionSchema),
  genre: z.array(filterOptionSchema),
  subgenre: z.array(filterOptionSchema),
  type: z.array(filterOptionSchema),
});

export const trackSchema = z.object({
  id: idSchema,
  title: z.string(),
  provider: z.enum(['deezer', 'itunes']),
  coverUrl: z.string().nullable(),
  /** The page of the track at the provider. */
  storeUrl: z.string().nullable(),
  /** Null when a fresh URL must be requested before every playback. */
  previewUrl: z.string().nullable(),
});

export const discoverySchema = z.object({
  artist: z.object({
    id: idSchema,
    name: z.string(),
    type: z.enum(['solo', 'band']).nullable(),
    genre: z.string().nullable(),
    picture: z
      .object({
        url: z.string(),
        credit: z.string().nullable(),
        license: z.string().nullable(),
        pageUrl: z.string().nullable(),
      })
      .nullable(),
    description: z
      .object({
        text: z.string(),
        source: z.enum(['wikipedia', 'generated', 'admin']),
        url: z.string().nullable(),
      })
      .nullable(),
  }),
  country: z.object({
    code: countryCodeSchema,
    name: z.string(),
    latitude: z.number(),
    longitude: z.number(),
    region: z.object({ slug: z.string(), name: z.string(), color: regionColorSchema }),
  }),
  /** At most 10. The first one is played. */
  tracks: z.array(trackSchema).min(1).max(10),
});

/** How a user reached an artist that was not chosen by a discovery. */
export const openArtistQuerySchema = z.strictObject({
  via: z.enum(['link', 'country', 'collection']).default('link'),
});

export const previewSchema = z.object({ url: z.string() });

export type Filters = z.infer<typeof filtersSchema>;
export type FilterName = keyof Filters;
export type FilterOption = z.infer<typeof filterOptionSchema>;
export type FilterOptions = z.infer<typeof filterOptionsSchema>;
export type OpenedVia = z.infer<typeof openArtistQuerySchema>['via'];
export type Track = z.infer<typeof trackSchema>;
export type Discovery = z.infer<typeof discoverySchema>;
export type Preview = z.infer<typeof previewSchema>;
