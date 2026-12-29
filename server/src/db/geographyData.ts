import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { type Continent, countryCodeSchema, regionColorSchema } from '@sonomad/shared';
import type { Countries } from 'world-countries';
import { z } from 'zod';

// The type definitions of the package do not match its ES module entry, so it is loaded as CommonJS.
const worldCountries = createRequire(import.meta.url)('world-countries') as Countries;

const seedFile = new URL('../../seeds/geography.json', import.meta.url);

const regionBase = {
  slug: z.string().regex(/^[a-z]+(-[a-z]+)*$/),
  name: z.string().min(1),
  countries: z.array(countryCodeSchema).min(1),
};

const geographySchema = z.strictObject({
  regions: z.array(
    z.discriminatedUnion('kind', [
      z.strictObject({ ...regionBase, kind: z.literal('main'), color: regionColorSchema }),
      z.strictObject({ ...regionBase, kind: z.literal('extra'), color: z.null() }),
    ]),
  ),
  overrides: z.record(z.string(), countryCodeSchema),
});

type GeographySeed = z.infer<typeof geographySchema>;

export interface CountrySeed {
  code: string;
  numericCode: string | null;
  name: string;
  continent: Continent;
  mainRegionSlug: string;
  latitude: number;
  longitude: number;
}

export interface Geography {
  regions: GeographySeed['regions'];
  countries: CountrySeed[];
  /** Codes that are counted as another country, for example XK as RS. */
  overrides: { sourceCode: string; targetCountryCode: string }[];
}

/** Joins the region lists from the seed file with facts from `world-countries`. */
export function loadGeography(): Geography {
  return buildGeography(JSON.parse(readFileSync(seedFile, 'utf8')));
}

export function buildGeography(seedJson: unknown): Geography {
  const seed = geographySchema.parse(seedJson);
  const facts = new Map(worldCountries.map((country) => [country.cca2, country]));
  const mainRegions = new Map<string, string>();

  for (const region of seed.regions) {
    if (region.kind !== 'main') continue;
    for (const code of region.countries) {
      const other = mainRegions.get(code);
      if (other) throw new Error(`${code} is in two main regions: ${other} and ${region.slug}`);
      mainRegions.set(code, region.slug);
    }
  }

  const countries = [...mainRegions].map(([code, mainRegionSlug]): CountrySeed => {
    const fact = facts.get(code);
    if (!fact) throw new Error(`${code} is not a known country code`);
    const [latitude, longitude] = fact.latlng;
    return {
      code,
      numericCode: fact.ccn3 || null,
      name: fact.name.common,
      continent: toContinent(code, fact.region, fact.subregion),
      mainRegionSlug,
      latitude,
      longitude,
    };
  });

  for (const region of seed.regions) {
    const unknown = region.countries.filter((code) => !mainRegions.has(code));
    if (unknown.length > 0) throw new Error(`${region.slug} lists unknown countries: ${unknown.join(', ')}`);
  }

  const overrides = Object.entries(seed.overrides).map(([sourceCode, targetCountryCode]) => {
    if (mainRegions.has(sourceCode)) throw new Error(`${sourceCode} is a country and an override`);
    if (!mainRegions.has(targetCountryCode)) {
      throw new Error(`${sourceCode} points to the unknown country ${targetCountryCode}`);
    }
    return { sourceCode, targetCountryCode };
  });

  return { regions: seed.regions, countries, overrides };
}

function toContinent(code: string, region: string, subregion: string): Continent {
  switch (region) {
    case 'Africa':
    case 'Asia':
    case 'Europe':
    case 'Oceania':
      return region;
    case 'Americas':
      return subregion === 'South America' ? 'South America' : 'North America';
    default:
      throw new Error(`${code} has no continent`);
  }
}
