import { type FilterOptions, filterOptionsSchema, type Filters } from '@sonomad/shared';
import { request } from './request.ts';

export function getFilterOptions(filters: Filters, signal: AbortSignal): Promise<FilterOptions> {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) if (value) query.set(name, value);
  return request(filterOptionsSchema, `/filters?${query}`, { signal });
}
