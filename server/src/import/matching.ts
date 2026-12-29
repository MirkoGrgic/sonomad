import { normaliseName } from '../lib/normaliseName.ts';
import type { ProviderCandidate } from '../providers/AudioProvider.ts';

export interface NamedArtist {
  /** Normalised name and aliases. */
  names: Set<string>;
  /** Those of the names that no other artist in MusicBrainz has. */
  uniqueNames: Set<string>;
  /** Main genres of the artist. */
  mainGenreIds: Set<number>;
}

export type NameMatch =
  | { result: 'matched'; candidate: ProviderCandidate }
  | { result: 'none' | 'ambiguous' };

/**
 * Accepts a candidate only if its name is the only equal one at the provider and belongs to one
 * artist in MusicBrainz. `toMainGenre` is given for providers that know the genre.
 */
export function matchByName(
  artist: NamedArtist,
  candidates: ProviderCandidate[],
  toMainGenre?: (genre: string) => number | undefined,
): NameMatch {
  const equal = candidates.filter((candidate) => artist.names.has(normaliseName(candidate.name)));
  const [candidate, another] = equal;
  if (!candidate) return { result: 'none' };
  if (another || !artist.uniqueNames.has(normaliseName(candidate.name))) {
    return { result: 'ambiguous' };
  }
  if (toMainGenre && artist.mainGenreIds.size > 0) {
    const genre = candidate.genre === null ? undefined : toMainGenre(candidate.genre);
    if (genre === undefined || !artist.mainGenreIds.has(genre)) return { result: 'ambiguous' };
  }
  return { result: 'matched', candidate };
}
