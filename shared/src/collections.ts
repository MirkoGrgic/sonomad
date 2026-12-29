import { z } from 'zod';
import { countryCodeSchema } from './geography.ts';

const idSchema = z.number().int().positive();

export const collectionNameSchema = z.strictObject({
  name: z
    .string('Enter a name.')
    .trim()
    .min(1, 'Enter a name.')
    .max(60, 'Use at most 60 characters.'),
});

export const collectionSchema = z.object({
  id: idSchema,
  name: z.string(),
  /** The first, permanent collection. It cannot be renamed or deleted. */
  isFavourites: z.boolean(),
  /** The artists that can be opened. The one added last comes first. */
  artistIds: z.array(idSchema),
  /** Pictures of up to four of them. */
  covers: z.array(z.string()).max(4),
});

/** Favourites come first, then the others by name. */
export const collectionsSchema = z.object({ collections: z.array(collectionSchema) });

export const collectionDetailsSchema = z.object({
  id: idSchema,
  name: z.string(),
  isFavourites: z.boolean(),
  artists: z.array(
    z.object({
      id: idSchema,
      name: z.string(),
      country: z.object({ code: countryCodeSchema, name: z.string() }),
      pictureUrl: z.string().nullable(),
    }),
  ),
});

export type Collection = z.infer<typeof collectionSchema>;
export type Collections = z.infer<typeof collectionsSchema>;
export type CollectionDetails = z.infer<typeof collectionDetailsSchema>;
