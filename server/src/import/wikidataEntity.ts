import { z } from 'zod';

const itemValue = z.object({ id: z.string() });

const claimSchema = z.object({
  rank: z.enum(['preferred', 'normal', 'deprecated']),
  mainsnak: z.object({ datavalue: z.object({ value: z.unknown() }).optional() }),
});

const entitySchema = z.object({
  id: z.string(),
  labels: z.record(z.string(), z.object({ value: z.string() })).optional(),
  claims: z.record(z.string(), z.array(claimSchema)).optional(),
  sitelinks: z.record(z.string(), z.object({ title: z.string() })).optional(),
});

export type WikidataEntity = z.infer<typeof entitySchema>;

/**
 * Reads a `wbgetentities` response. The keys are the requested IDs, also when an entity was merged
 * into another one. Deleted entities are left out.
 */
export function parseEntities(body: unknown): Map<string, WikidataEntity> {
  const { entities } = z.object({ entities: z.record(z.string(), z.unknown()) }).parse(body);
  const present = Object.entries(entities).filter(
    ([, entity]) => !(typeof entity === 'object' && entity !== null && 'missing' in entity),
  );
  return new Map(present.map(([id, entity]) => [id, entitySchema.parse(entity)]));
}

/** Values of a property with the best rank. */
function values(entity: WikidataEntity, property: string): unknown[] {
  const claims = entity.claims?.[property] ?? [];
  const preferred = claims.filter((claim) => claim.rank === 'preferred');
  const best = preferred.length > 0 ? preferred : claims.filter((c) => c.rank === 'normal');
  return best.map((claim) => claim.mainsnak.datavalue?.value).filter((v) => v !== undefined);
}

export function itemIds(entity: WikidataEntity, property: string): string[] {
  return values(entity, property).flatMap((value) => {
    const { success, data } = itemValue.safeParse(value);
    return success ? [data.id] : [];
  });
}

export function firstString(entity: WikidataEntity, property: string): string | null {
  return values(entity, property).find((value) => typeof value === 'string') ?? null;
}

export const PROPERTY = {
  placeOfBirth: 'P19',
  placeOfFormation: 'P740',
  citizenship: 'P27',
  countryOfOrigin: 'P495',
  country: 'P17',
  image: 'P18',
} as const;
