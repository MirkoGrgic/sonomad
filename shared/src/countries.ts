import { z } from 'zod';
import { countryCodeSchema } from './geography.ts';

export const countryDetailsSchema = z.object({
  code: countryCodeSchema,
  description: z
    .object({
      text: z.string(),
      source: z.enum(['wikipedia', 'admin']),
      url: z.string().nullable(),
    })
    .nullable(),
  /** Main genres, the most frequent first. */
  genres: z.array(
    z.object({ slug: z.string(), name: z.string(), count: z.number().int().positive() }),
  ),
});

/** Pages start with 1 and have 20 artists in alphabetical order. */
export const countryArtistsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export const countryArtistsSchema = z.object({
  artists: z.array(z.object({ id: z.number().int().positive(), name: z.string() })),
  page: z.number().int().positive(),
  /** 0 if the country has no artists. */
  pageCount: z.number().int().nonnegative(),
});

export type CountryDetails = z.infer<typeof countryDetailsSchema>;
export type CountryArtists = z.infer<typeof countryArtistsSchema>;
