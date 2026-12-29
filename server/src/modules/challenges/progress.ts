import type { RuleType } from '@sonomad/shared';

export interface Rule {
  ruleType: RuleType;
  amount: number;
  region: string | null;
  continent: string | null;
}

/** What a user has heard and collected, computed from the stored listens, stamps and collections. */
export interface Activity {
  /** Every country, with its main and extra regions. */
  countries: {
    continent: string;
    regions: string[];
    isVisited: boolean;
    hasArtists: boolean;
  }[];
  listens: number;
  mainGenres: number;
  subgenres: number;
  regionalGenres: number;
  /** The most countries from which one main genre was heard. */
  genreCountries: number;
  /** The number of published artists in the smallest scene heard, or null before the first one. */
  smallestScene: number | null;
  /** The longest distance between two listens in a row. */
  longestHaulKm: number;
  /** The most artists in a row that were reached by "Find similar". */
  similarChain: number;
  /** The most countries in one collection. */
  collectionCountries: number;
}

/** A challenge is completed when `progress` reaches `needed`. */
export function progressOf(
  rule: Rule,
  activity: Activity,
): { progress: number; needed: number } {
  const upTo = (value: number, needed = rule.amount) => ({
    progress: Math.min(value, needed),
    needed,
  });
  const place = (isInside: (country: Activity['countries'][number]) => boolean) => {
    const inside = activity.countries.filter(isInside);
    const available = inside.filter((country) => country.hasArtists).length;
    // Never more than the countries that can be visited, but an empty region is not completed.
    return upTo(
      inside.filter((country) => country.isVisited).length,
      Math.max(1, Math.min(rule.amount, available)),
    );
  };

  switch (rule.ruleType) {
    case 'countries_visited':
      return upTo(activity.countries.filter((country) => country.isVisited).length);
    case 'region_countries':
      return place(({ regions }) => regions.includes(rule.region ?? ''));
    case 'continent_countries':
      return place(({ continent }) => continent === rule.continent);
    case 'main_genres_heard':
      return upTo(activity.mainGenres);
    case 'subgenres_heard':
      return upTo(activity.subgenres);
    case 'regional_genres_heard':
      return upTo(activity.regionalGenres);
    case 'genre_countries':
      return upTo(activity.genreCountries);
    case 'listens_total':
      return upTo(activity.listens);
    case 'small_scene': {
      const { smallestScene } = activity;
      return upTo(smallestScene !== null && smallestScene <= rule.amount ? 1 : 0, 1);
    }
    case 'long_haul':
      return upTo(Math.floor(activity.longestHaulKm));
    case 'similar_chain':
      return upTo(activity.similarChain);
    case 'collection_countries':
      return upTo(activity.collectionCountries);
  }
}
