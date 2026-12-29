import { normaliseName } from '../lib/normaliseName.ts';

export interface Place {
  city: string | null;
  wikidataId: string | null;
  countryCode: string | null;
}

/**
 * Decides the country of an artist from a former country. Both sources must name the same city,
 * and the city must lie in a country of today. Otherwise an administrator decides.
 */
export function resolveFormerCountry(
  musicbrainz: Place | undefined,
  wikidata: Place | undefined,
): { countryCode: string; city: string } | undefined {
  if (!musicbrainz?.city || !musicbrainz.countryCode || !wikidata) return undefined;
  const same =
    musicbrainz.wikidataId && wikidata.wikidataId
      ? musicbrainz.wikidataId === wikidata.wikidataId
      : wikidata.city !== null && normaliseName(musicbrainz.city) === normaliseName(wikidata.city);
  return same ? { countryCode: musicbrainz.countryCode, city: musicbrainz.city } : undefined;
}
