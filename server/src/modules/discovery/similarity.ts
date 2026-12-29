import { chooseWeighted, type Random } from './selection.ts';

export interface SimilarCandidate {
  id: number;
  /** Subgenres that both artists have, and all subgenres of the two. */
  sharedSubgenres: number;
  allSubgenres: number;
  sameCountry: boolean;
  sameRegion: boolean;
  sharedExtraRegion: boolean;
  sameContinent: boolean;
}

const GENRE_WEIGHT = 0.65;
const PLACE_WEIGHT = 0.35;
const BEST = 20;

/** The same country scores lower than the same region, so the globe usually travels. */
export function placeScore(candidate: SimilarCandidate): number {
  if (candidate.sameCountry) return 0.4;
  if (candidate.sameRegion) return 1;
  if (candidate.sharedExtraRegion) return 0.8;
  if (candidate.sameContinent) return 0.5;
  return 0.1;
}

export function genreScore({ sharedSubgenres, allSubgenres }: SimilarCandidate): number {
  return 0.5 + 0.5 * (allSubgenres === 0 ? 0 : sharedSubgenres / allSubgenres);
}

/** `byGenre` is false if the first artist has no genre. */
export function chooseSimilar(
  candidates: SimilarCandidate[],
  byGenre: boolean,
  random: Random,
): number {
  const best = candidates
    .map((candidate) => {
      const place = placeScore(candidate);
      const score = byGenre
        ? GENRE_WEIGHT * genreScore(candidate) + PLACE_WEIGHT * place
        : place;
      // Many artists have the same score. Without a random order the same 20 would always win.
      return { id: candidate.id, score, order: random() };
    })
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, BEST);
  return chooseWeighted(best, ({ score }) => score, random).id;
}
