import type { FilterName, FilterOption, Filters } from '@sonomad/shared';
import { sentenceCase } from '../../lib/text.ts';

/** The chosen options. Their names are kept, so the tags need no request. */
export type ActiveFilters = Partial<Record<FilterName, Pick<FilterOption, 'value' | 'name'>>>;

/** In the order of the menu. */
export const filterNames = [
  'continent',
  'region',
  'country',
  'genre',
  'subgenre',
  'type',
] as const satisfies FilterName[];

export const filterLabels: Record<FilterName, string> = {
  continent: 'Continent',
  region: 'Region',
  country: 'Country',
  genre: 'Genre',
  subgenre: 'Subgenre',
  type: 'Solo or band',
};

export const optionLabel = (name: string) => (name === 'solo' ? 'Solo artist' : sentenceCase(name));

/** The form that the API takes. */
export function toFilters(active: ActiveFilters): Filters {
  return Object.fromEntries(
    Object.entries(active).map(([name, option]) => [name, option.value]),
  );
}

export function without(active: ActiveFilters, name: FilterName): ActiveFilters {
  return Object.fromEntries(Object.entries(active).filter(([key]) => key !== name));
}
