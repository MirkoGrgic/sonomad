/** Returns a number from 0 up to, but not including, 1. Tests pass a fixed generator. */
export type Random = () => number;

/** Keeps very small scenes from dominating when a genre is chosen. */
const SMOOTHING = 20;
/** Share of the seen artists that can come back when nothing new is left. */
const REPEATED_SHARE = 0.2;

export interface CountryScene {
  code: string;
  /** All published artists of the country. */
  total: number;
  /** Those of them that belong to the chosen genre. */
  inGenre: number;
}

/**
 * Without a genre every country has the same chance. With one, countries are weighted by its share
 * in their scene. `share` is its share in the whole catalogue.
 */
export function chooseCountry(
  scenes: CountryScene[],
  share: number | undefined,
  random: Random,
): string {
  const weightOf = ({ inGenre, total }: CountryScene) =>
    share === undefined ? 1 : (inGenre + SMOOTHING * share) / (total + SMOOTHING);
  return chooseWeighted(scenes, weightOf, random).code;
}

export function chooseOne<T>(items: T[], random: Random): T {
  return chooseWeighted(items, () => 1, random);
}

export function chooseWeighted<T>(items: T[], weightOf: (item: T) => number, random: Random): T {
  const last = items.at(-1);
  if (last === undefined) throw new Error('There is nothing to choose from');
  let left = random() * items.reduce((sum, item) => sum + weightOf(item), 0);
  for (const item of items) {
    left -= weightOf(item);
    if (left < 0) return item;
  }
  // Rounding can leave a tiny rest.
  return last;
}

/** From artists ordered by when they were last seen, returns those seen longest ago. */
export function longestAgo(seen: number[]): number[] {
  return seen.slice(0, Math.max(1, Math.floor(seen.length * REPEATED_SHARE)));
}
