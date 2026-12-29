import { readFileSync } from 'node:fs';
import { artworkKeys, metals, ruleTypes } from '@sonomad/shared';
import { z } from 'zod';

const seedFile = new URL('../../seeds/challenges.json', import.meta.url);

const challengesSchema = z.array(
  z.strictObject({
    slug: z.string().regex(/^[a-z]+(-[a-z]+)*$/),
    title: z.string().min(1).max(60),
    description: z.string().min(1).max(160),
    artwork: z.enum(artworkKeys),
    metal: z.enum(metals),
    rule: z.enum(ruleTypes),
    amount: z.number().int().positive(),
    region: z.string().optional(),
    continent: z.string().optional(),
  }),
);

export type ChallengeSeed = z.infer<typeof challengesSchema>[number];

/** The 50 badges that the app starts with. */
export const loadChallenges = (): ChallengeSeed[] =>
  challengesSchema.parse(JSON.parse(readFileSync(seedFile, 'utf8')));
