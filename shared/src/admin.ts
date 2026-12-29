import { z } from 'zod';
import { userSchema } from './accounts.ts';
import { trackSchema } from './discovery.ts';
import { countryCodeSchema, regionColorSchema } from './geography.ts';

/** Schemas of the administration. Messages are shown under the fields of the forms. */

const idSchema = z.number().int().positive();
const nameSchema = (max: number) =>
  z
    .string('Enter a name.')
    .trim()
    .min(1, 'Enter a name.')
    .max(max, `Use at most ${max} characters.`);
/** An empty text means that there is none. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .transform((text) => text || null)
    .nullable();
const chosenCountrySchema = z
  .string('Choose a country.')
  .regex(/^[A-Z]{2}$/, 'Choose a country.');
const searchSchema = z.string().trim().max(200).default('');
const pageSchema = z.coerce.number().int().min(1).max(100_000).default(1);

/** Part of every list. Pages start with 1 and have 50 rows. */
const listShape = { total: z.number().int().nonnegative(), pageCount: z.number().int().positive() };

const countryRefSchema = z.object({ code: countryCodeSchema, name: z.string() });
const genreRefSchema = z.object({ id: idSchema, name: z.string() });
const regionRefSchema = z.object({ id: idSchema, name: z.string() });

// Artists

export const artistStatuses = ['published', 'review', 'pending', 'hidden'] as const;

export const adminArtistsQuerySchema = z.strictObject({
  q: searchSchema,
  country: countryCodeSchema.optional(),
  status: z.enum(artistStatuses).optional(),
  page: pageSchema,
});

export const adminArtistsSchema = z.object({
  ...listShape,
  artists: z.array(
    z.object({
      id: idSchema,
      name: z.string(),
      pictureUrl: z.string().nullable(),
      country: countryRefSchema.nullable(),
      genre: z.string().nullable(),
      status: z.enum(artistStatuses),
    }),
  ),
});

const providerSchema = z.enum(['deezer', 'itunes']);
const externalIdSchema = z.string().regex(/^[0-9]{1,20}$/);

/** A profile of an artist at an audio provider. */
export const audioProfileRefSchema = z.strictObject({
  provider: providerSchema,
  externalId: externalIdSchema,
});

export const audioProfileSchema = z.object({
  provider: providerSchema,
  externalId: z.string(),
  name: z.string(),
  url: z.string().nullable(),
  pictureUrl: z.string().nullable(),
  /** The artist in Sonomad that already uses this profile. */
  usedBy: z.object({ id: idSchema, name: z.string() }).nullable(),
});

export const audioSearchQuerySchema = z.strictObject({
  q: z.string('Enter a name.').trim().min(1, 'Enter a name.').max(200),
});
/** `failed` lists the providers that did not answer. */
export const audioSearchSchema = z.object({
  profiles: z.array(audioProfileSchema),
  failed: z.array(providerSchema),
});

const adminTrackSchema = trackSchema.omit({ id: true }).extend({ externalId: z.string() });
export const audioProfileTracksSchema = z.object({ tracks: z.array(adminTrackSchema) });

export const adminArtistSchema = z.object({
  id: idSchema,
  name: z.string(),
  type: z.enum(['solo', 'band']).nullable(),
  country: countryRefSchema
    .extend({ region: z.object({ name: z.string(), color: regionColorSchema }) })
    .nullable(),
  city: z.string().nullable(),
  /** The first one is shown to visitors. */
  genres: z.array(genreRefSchema),
  description: z
    .object({
      text: z.string(),
      source: z.enum(['wikipedia', 'generated', 'admin']),
      url: z.string().nullable(),
    })
    .nullable(),
  pictureUrl: z.string().nullable(),
  status: z.enum(artistStatuses),
  /** An administrator has to choose the country. */
  isOriginUnclear: z.boolean(),
  /** The profile that the tracks come from. */
  profile: z
    .object({
      provider: providerSchema,
      externalId: z.string(),
      url: z.string().nullable(),
      method: z.enum(['link', 'name', 'admin']),
    })
    .nullable(),
  /** Only tracks with a preview. */
  tracks: z.array(adminTrackSchema.extend({ id: idSchema })),
  /** What the sources say about the origin. */
  evidence: z.array(
    z.object({
      source: z.enum(['musicbrainz', 'wikidata']),
      city: z.string().nullable(),
      country: countryRefSchema.nullable(),
    }),
  ),
});

export const artistNameSchema = z.strictObject({ name: nameSchema(200) });
export const artistCountrySchema = z.strictObject({ countryCode: chosenCountrySchema });
export const artistCitySchema = z.strictObject({ city: optionalText(100) });
/** Without a text, the artist gets a sentence made of the other data. */
export const artistDescriptionSchema = z.strictObject({ description: optionalText(1000) });

/** Only the given values change. */
export const artistChangeSchema = z.strictObject({
  ...artistNameSchema.partial().shape,
  ...artistCountrySchema.partial().shape,
  ...artistCitySchema.partial().shape,
  ...artistDescriptionSchema.partial().shape,
  genreIds: z
    .array(idSchema)
    .max(10, 'Use at most 10 genres.')
    .refine((ids) => new Set(ids).size === ids.length, 'Choose every genre once.')
    .optional(),
  isHidden: z.boolean().optional(),
});

export const newArtistSchema = z.strictObject({
  ...audioProfileRefSchema.shape,
  countryCode: chosenCountrySchema,
});

// Review

/** Former countries, countries that differ between the sources, and unclear audio matches. */
export const reviewKinds = ['former', 'differs', 'audio'] as const;
export const reviewKindSchema = z.enum(reviewKinds);
export const reviewCountsSchema = z.record(reviewKindSchema, z.number().int().nonnegative());
export const reviewQuerySchema = z.strictObject({
  /** IDs of the artists left for later, separated by commas. */
  skip: z
    .string()
    .regex(/^\d{1,15}(,\d{1,15})*$/)
    .transform((ids) => ids.split(',').map(Number))
    .pipe(z.array(idSchema).max(500))
    .optional(),
});
export const reviewItemSchema = z.object({ artist: adminArtistSchema.nullable() });

// Genres

export const adminGenresQuerySchema = z.strictObject({
  q: searchSchema,
  /** ID of a main genre. */
  main: z.coerce.number().int().positive().optional(),
  page: pageSchema,
});

const adminGenreRowSchema = z.object({
  id: idSchema,
  name: z.string(),
  /** Null for a main genre. */
  parent: genreRefSchema.nullable(),
  homeRegion: regionRefSchema.nullable(),
  artistCount: z.number().int().nonnegative(),
});

export const adminGenresSchema = z.object({
  ...listShape,
  genres: z.array(adminGenreRowSchema),
  mainGenres: z.array(genreRefSchema),
});

export const adminGenreSchema = adminGenreRowSchema.extend({
  /** Names in MusicBrainz and at the audio providers that lead to this genre. */
  aliases: z.array(z.string()),
  subgenreCount: z.number().int().nonnegative(),
});

export const genreNameSchema = z.strictObject({ name: nameSchema(100) });
export const genreChangeSchema = z.strictObject({
  name: nameSchema(100).optional(),
  parentId: idSchema.nullable().optional(),
  homeRegionId: idSchema.nullable().optional(),
});
export const newGenreSchema = z.strictObject({
  name: nameSchema(100),
  parentId: z.coerce.number('Choose a main genre.').int().positive('Choose a main genre.'),
});
export const genreAliasSchema = z.strictObject({ alias: nameSchema(100) });

// Regions and countries

export const adminRegionSchema = z.object({
  id: idSchema,
  slug: z.string(),
  name: z.string(),
  kind: z.enum(['main', 'extra']),
  /** Null for an extra region. */
  color: regionColorSchema.nullable(),
  countries: z.array(countryRefSchema),
});
export const adminRegionsSchema = z.object({ regions: z.array(adminRegionSchema) });

export const regionNameSchema = z.strictObject({ name: nameSchema(60) });

/** The text on a region colour is dark and needs a contrast of at least 4.5:1 (WCAG AA). */
export const TEXT_ON_REGION = '#0C1F24';
const luminance = (color: string) => {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const part = parseInt(color.slice(start, start + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
export const contrastOnRegion = (color: string) =>
  (luminance(color) + 0.05) / (luminance(TEXT_ON_REGION) + 0.05);

export const regionColorChangeSchema = z.strictObject({
  color: z
    .string('Enter a colour.')
    .trim()
    .toUpperCase()
    .regex(/^#[0-9A-F]{6}$/, 'Enter a colour such as #E8607C.')
    .refine((color) => !/^#[0-9A-F]{6}$/.test(color) || contrastOnRegion(color) >= 4.5, {
      message: 'This colour is too dark for the text on it.',
    }),
});

export const regionChangeSchema = z.strictObject({
  ...regionNameSchema.partial().shape,
  ...regionColorChangeSchema.partial().shape,
  /** Only for extra regions. The main region is a value of the country. */
  countryCodes: z.array(countryCodeSchema).max(300).optional(),
});

export const adminCountryRowSchema = countryRefSchema.extend({
  region: regionRefSchema.extend({ color: regionColorSchema }),
  extraRegions: z.array(regionRefSchema),
  artistCount: z.number().int().nonnegative(),
});
export const adminCountriesSchema = z.object({ countries: z.array(adminCountryRowSchema) });

export const adminCountrySchema = adminCountryRowSchema.extend({
  description: z
    .object({
      text: z.string(),
      source: z.enum(['wikipedia', 'admin']),
      url: z.string().nullable(),
    })
    .nullable(),
});

export const countryDescriptionSchema = z.strictObject({ description: optionalText(1000) });
export const countryChangeSchema = z.strictObject({
  ...countryDescriptionSchema.partial().shape,
  regionId: idSchema.optional(),
  extraRegionIds: z.array(idSchema).max(100).optional(),
});

// Users

export const adminUsersQuerySchema = z.strictObject({ q: searchSchema, page: pageSchema });
const adminUserSchema = userSchema.extend({ isActive: z.boolean() });
export const adminUsersSchema = z.object({ ...listShape, users: z.array(adminUserSchema) });
export const adminUserChangeSchema = z.strictObject({
  role: z.enum(['user', 'admin']).optional(),
  isActive: z.boolean().optional(),
});

/** The answer after something was created. */
export const createdSchema = z.object({ id: idSchema });

export type ArtistStatus = (typeof artistStatuses)[number];
export type AdminArtistsQuery = z.output<typeof adminArtistsQuerySchema>;
export type AdminArtists = z.infer<typeof adminArtistsSchema>;
export type AdminArtist = z.infer<typeof adminArtistSchema>;
export type AdminTrack = z.infer<typeof adminTrackSchema>;
export type ArtistChange = z.infer<typeof artistChangeSchema>;
export type NewArtist = z.infer<typeof newArtistSchema>;
export type AudioProfileRef = z.infer<typeof audioProfileRefSchema>;
export type AudioProfile = z.infer<typeof audioProfileSchema>;
export type AudioSearch = z.infer<typeof audioSearchSchema>;
export type AudioProfileTracks = z.infer<typeof audioProfileTracksSchema>;
export type ReviewKind = z.infer<typeof reviewKindSchema>;
export type ReviewCounts = z.infer<typeof reviewCountsSchema>;
export type ReviewItem = z.infer<typeof reviewItemSchema>;
export type AdminGenresQuery = z.output<typeof adminGenresQuerySchema>;
export type AdminGenres = z.infer<typeof adminGenresSchema>;
export type AdminGenre = z.infer<typeof adminGenreSchema>;
export type GenreChange = z.infer<typeof genreChangeSchema>;
export type NewGenre = z.infer<typeof newGenreSchema>;
export type AdminRegion = z.infer<typeof adminRegionSchema>;
export type AdminRegions = z.infer<typeof adminRegionsSchema>;
export type RegionChange = z.infer<typeof regionChangeSchema>;
export type AdminCountryRow = z.infer<typeof adminCountryRowSchema>;
export type AdminCountries = z.infer<typeof adminCountriesSchema>;
export type AdminCountry = z.infer<typeof adminCountrySchema>;
export type CountryChange = z.infer<typeof countryChangeSchema>;
export type AdminUsersQuery = z.output<typeof adminUsersQuerySchema>;
export type AdminUser = z.infer<typeof adminUserSchema>;
export type AdminUsers = z.infer<typeof adminUsersSchema>;
export type AdminUserChange = z.infer<typeof adminUserChangeSchema>;
