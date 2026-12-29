import type { Filters } from '@sonomad/shared';
import { type ProviderName, providerNames } from '../../providers/AudioProvider.ts';

export interface CandidateQuery {
  filters: Filters;
  /** Artists that depend on another provider are not offered. */
  providers: ProviderName[];
  /** Artists to leave out. */
  except?: number[];
  /** The only artists to choose from. */
  only?: number[];
}

/**
 * Every published artist has a preview from some provider, so the tracks matter only when a provider
 * is off. Reading them for the whole catalogue would take most of the time of a query.
 */
export const isPlayable = (providers: ProviderName[], parameter: string) =>
  providerNames.every((name) => providers.includes(name))
    ? `cardinality(${parameter}::text[]) > 0`
    : `exists (
      select 1 from tracks t
      where t.artist_id = a.id and t.has_preview and t.provider = any(${parameter}::text[]))`;

/**
 * Genres are matched with all their subgenres. The artists of the genre are collected once, not
 * looked up for every artist of the catalogue.
 */
export const inGenre = (slug: string) => `a.id in (
  select ag.artist_id from artist_genres ag
  where ag.genre_id in (
    select g.id from genres g left join genres parent on parent.id = g.parent_id
    where ${slug} in (g.slug, parent.slug)))`;

/** The published artists `a` in the countries `c` that match a query. It uses $1 to $9. */
export const candidates = ({ providers }: Pick<CandidateQuery, 'providers'>) => `
  from artists a
  join countries c on c.code = a.country_code
  where a.status = 'published'
    and ${isPlayable(providers, '$1')}
    and a.id <> all($2::bigint[])
    and ($3::bigint[] is null or a.id = any($3))
    and ($4::text is null or c.continent = $4)
    and ($5::text is null or exists (
      select 1 from regions r
      where r.slug = $5 and (
        r.id = c.main_region_id
        or exists (
          select 1 from country_regions cr where cr.country_code = c.code and cr.region_id = r.id))))
    and ($6::text is null or c.code = $6)
    and ($7::text is null or a.type = $7)
    and ($8::text is null or ${inGenre('$8')})
    and ($9::text is null or ${inGenre('$9')})`;

export const parameters = ({ filters, providers, except, only }: CandidateQuery) => [
  providers,
  except ?? [],
  only ?? null,
  filters.continent ?? null,
  filters.region ?? null,
  filters.country ?? null,
  filters.type ?? null,
  filters.genre ?? null,
  filters.subgenre ?? null,
];
