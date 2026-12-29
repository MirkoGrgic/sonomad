import { z } from 'zod';
import { continents, countryCodeSchema, regionColorSchema } from './geography.ts';

const idSchema = z.number().int().positive();

/** The prepared drawings with their names. No other can be used for a badge. */
export const artworks = {
  footprint: 'Footprint',
  compass: 'Compass',
  'tuning-fork': 'Tuning fork',
  branch: 'Branch',
  drum: 'Drum',
  thread: 'Thread',
  ear: 'Ear',
  vinyl: 'Vinyl record',
  africa: 'Africa',
  asia: 'Asia',
  europe: 'Europe',
  'north-america': 'North America',
  'south-america': 'South America',
  oceania: 'Oceania',
  gusle: 'Gusle',
  nyckelharpa: 'Nyckelharpa',
  accordion: 'Accordion',
  cimbalom: 'Cimbalom',
  oud: 'Oud',
  djembe: 'Djembe',
  likembe: 'Likembe',
  krar: 'Krar',
  timbila: 'Timbila',
  dombra: 'Dombra',
  tabla: 'Tabla',
  shamisen: 'Shamisen',
  gong: 'Gong',
  maracas: 'Maracas',
  banjo: 'Banjo',
  didgeridoo: 'Didgeridoo',
  lantern: 'Lantern',
  arrow: 'Arrow',
  chain: 'Chain',
  suitcase: 'Suitcase',
  'star-map': 'Star map',
  tent: 'Tent',
  road: 'Road',
  headphones: 'Headphones',
  ticket: 'Ticket',
} as const;

export type ArtworkKey = keyof typeof artworks;
export const artworkKeys = Object.keys(artworks) as [ArtworkKey, ...ArtworkKey[]];
/** Not used by the 50 badges of the first version, so administrators can choose them at once. */
export const neutralArtworks: ArtworkKey[] = ['star-map', 'tent', 'road', 'headphones', 'ticket'];

export const metals = ['bronze', 'silver', 'gold'] as const;
export type Metal = (typeof metals)[number];

export const badgeGroups = [
  'Countries',
  'Genres',
  'Listening',
  'Continents',
  'Regions',
  'Special',
] as const;
export type BadgeGroup = (typeof badgeGroups)[number];

/** Every rule compares one number with the `amount` of the challenge. */
export const challengeRules = {
  countries_visited: { group: 'Countries', name: 'Countries heard', amount: 'Countries' },
  region_countries: { group: 'Regions', name: 'Countries of one region', amount: 'Countries' },
  continent_countries: {
    group: 'Continents',
    name: 'Countries of one continent',
    amount: 'Countries',
  },
  main_genres_heard: { group: 'Genres', name: 'Main genres heard', amount: 'Main genres' },
  subgenres_heard: { group: 'Genres', name: 'Subgenres heard', amount: 'Subgenres' },
  regional_genres_heard: {
    group: 'Genres',
    name: 'Genres with a home region heard',
    amount: 'Genres',
  },
  genre_countries: {
    group: 'Genres',
    name: 'One main genre from several countries',
    amount: 'Countries',
  },
  listens_total: { group: 'Listening', name: 'Tracks heard', amount: 'Tracks' },
  small_scene: {
    group: 'Special',
    name: 'An artist from a country with few artists',
    amount: 'At most this many artists',
  },
  long_haul: {
    group: 'Special',
    name: 'Two tracks in a row from distant countries',
    amount: 'Kilometres',
  },
  similar_chain: {
    group: 'Special',
    name: 'Artists in a row through "Find similar"',
    amount: 'Artists',
  },
  collection_countries: {
    group: 'Special',
    name: 'One collection with artists from several countries',
    amount: 'Countries',
  },
} as const satisfies Record<string, { group: BadgeGroup; name: string; amount: string }>;

export type RuleType = keyof typeof challengeRules;
export const ruleTypes = Object.keys(challengeRules) as [RuleType, ...RuleType[]];

export const badgeSchema = z.object({
  id: idSchema,
  title: z.string(),
  /** The condition in a few words, such as "10 countries". */
  description: z.string(),
  artworkKey: z.enum(artworkKeys),
  metal: z.enum(metals),
  ruleType: z.enum(ruleTypes),
});

export const myBadgesSchema = z.object({
  /** All active challenges, and those that the user has earned before they were switched off. */
  badges: z.array(
    badgeSchema.extend({
      /** At most `needed`. */
      progress: z.number().int().nonnegative(),
      needed: z.number().int().positive(),
      earnedAt: z.iso.datetime().nullable(),
    }),
  ),
});

export const newBadgesSchema = z.object({ badges: z.array(badgeSchema) });

export const passportSchema = z.object({
  /** One for every visited country. The first visit comes first. */
  stamps: z.array(
    z.object({
      code: countryCodeSchema,
      name: z.string(),
      region: z.object({ slug: z.string(), color: regionColorSchema }),
      visitedAt: z.iso.datetime(),
    }),
  ),
  /** The main regions with the number of visited countries and of all countries with artists. */
  regions: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      color: regionColorSchema,
      visited: z.number().int().nonnegative(),
      total: z.number().int().nonnegative(),
    }),
  ),
  /** Main genres. The one heard most often comes first. */
  genres: z.array(z.string()),
});

export const listenStartSchema = z.strictObject({
  trackId: idSchema,
  via: z.enum(['random', 'similar', 'country', 'link', 'collection']),
});
export const listenStartedSchema = z.object({ listenId: idSchema });
export const listenCompletedSchema = newBadgesSchema.extend({
  /** The code of a country that was visited for the first time. */
  newStamp: countryCodeSchema.nullable(),
});

// Administration

const text = (what: string, max: number) =>
  z
    .string(`Enter a ${what}.`)
    .trim()
    .min(1, `Enter a ${what}.`)
    .max(max, `Use at most ${max} characters.`);

const ruleShape = {
  ruleType: z.enum(ruleTypes, 'Choose a condition.'),
  amount: z.coerce
    .number('Enter a number.')
    .int('Enter a whole number.')
    .min(1, 'Enter a number above 0.')
    .max(20_000, 'Enter a number up to 20,000.'),
  /** Only for the rule about a region. */
  region: z.string().min(1, 'Choose a region.').max(100).optional(),
  /** Only for the rule about a continent. */
  continent: z.enum(continents, 'Choose a continent.').optional(),
};
const artworkShape = {
  artworkKey: z.enum(artworkKeys, 'Choose a drawing.'),
  metal: z.enum(metals, 'Choose a metal.'),
};
const titleShape = { title: text('title', 60) };
const descriptionShape = { description: text('description', 160) };

type Place = Partial<Record<'region' | 'continent', string | undefined>>;
/** A rule about a region needs one, and no other rule may have it. The same holds for continents. */
function checkPlace(
  { ruleType, region, continent }: Place & { ruleType?: RuleType | undefined },
  context: z.RefinementCtx,
): void {
  const places = [
    ['region', region, ruleType === 'region_countries'],
    ['continent', continent, ruleType === 'continent_countries'],
  ] as const;
  for (const [name, value, isNeeded] of places) {
    if ((value !== undefined) === isNeeded) continue;
    const message = isNeeded ? `Choose a ${name}.` : `This condition has no ${name}.`;
    context.addIssue({ code: 'custom', path: [name], message });
  }
}

export const challengeTitleSchema = z.strictObject(titleShape);
export const challengeDescriptionSchema = z.strictObject(descriptionShape);
export const challengeRuleSchema = z.strictObject(ruleShape).superRefine(checkPlace);
export const challengeArtworkSchema = z.strictObject(artworkShape);
export const newChallengeSchema = z
  .strictObject({ ...titleShape, ...descriptionShape, ...ruleShape, ...artworkShape })
  .superRefine(checkPlace);

/** Values that are missing stay as they are. A condition or a drawing changes only as a whole. */
export const challengeChangeSchema = z.strictObject({
  ...challengeTitleSchema.partial().shape,
  ...challengeDescriptionSchema.partial().shape,
  rule: challengeRuleSchema.optional(),
  artwork: challengeArtworkSchema.optional(),
  isActive: z.boolean().optional(),
});

export const adminChallengeSchema = badgeSchema.extend({
  amount: z.number().int(),
  region: z.object({ slug: z.string(), name: z.string() }).nullable(),
  continent: z.enum(continents).nullable(),
  isActive: z.boolean(),
  /** The number of users who have the badge. */
  earnedCount: z.number().int().nonnegative(),
});
export const adminChallengesSchema = z.object({ challenges: z.array(adminChallengeSchema) });

export type Badge = z.infer<typeof badgeSchema>;
export type MyBadges = z.infer<typeof myBadgesSchema>;
export type MyBadge = MyBadges['badges'][number];
export type NewBadges = z.infer<typeof newBadgesSchema>;
export type Passport = z.infer<typeof passportSchema>;
export type Stamp = Passport['stamps'][number];
export type ListenStart = z.infer<typeof listenStartSchema>;
export type ListenCompleted = z.infer<typeof listenCompletedSchema>;
export type ChallengeRule = z.infer<typeof challengeRuleSchema>;
export type NewChallenge = z.infer<typeof newChallengeSchema>;
export type ChallengeChange = z.infer<typeof challengeChangeSchema>;
export type AdminChallenge = z.infer<typeof adminChallengeSchema>;
export type AdminChallenges = z.infer<typeof adminChallengesSchema>;
