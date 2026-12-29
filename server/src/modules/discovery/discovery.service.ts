import type { Discovery, Filters } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import { AppError } from '../../errors.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { findDiscovery } from '../artists/artists.repository.ts';
import type { CandidateQuery } from './candidates.repository.ts';
import {
  findCandidateCountries,
  findCandidateIds,
  findPrimaryGenres,
  findScenes,
} from './discovery.repository.ts';
import { findSimilarCandidates, findSource } from './similar.repository.ts';
import { chooseSimilar } from './similarity.ts';
import { chooseCountry, chooseOne, longestAgo, type Random } from './selection.ts';

export interface DiscoveryOptions {
  providers: ProviderName[];
  random: Random;
}

/** Random Discovery. `seen` starts with the oldest artist. */
export async function discover(
  db: Queryable,
  filters: Filters,
  seen: number[],
  { providers, random }: DiscoveryOptions,
): Promise<Discovery> {
  let query: CandidateQuery = { filters, providers, except: seen };
  let countries = await findCandidateCountries(db, query);
  if (countries.length === 0 && seen.length > 0) {
    const matching = new Set(await findCandidateIds(db, { filters, providers, only: seen }));
    query = { filters, providers, only: longestAgo(seen.filter((id) => matching.has(id))) };
    countries = await findCandidateCountries(db, query);
  }
  if (countries.length === 0) {
    throw new AppError(404, 'NO_MATCH', 'No artist matches these filters.');
  }

  const country = await chooseScene(db, countries, filters.subgenre ?? filters.genre, random);
  const inCountry = { ...query, filters: { ...filters, country } };
  const byGenre = filters.genre === undefined && filters.subgenre === undefined;
  const genre = byGenre ? chooseOne(await findPrimaryGenres(db, inCountry), random) : undefined;
  const id = chooseOne(await findCandidateIds(db, inCountry, genre), random);

  return load(db, id, providers);
}

/** Find similar. */
export async function discoverSimilar(
  db: Queryable,
  artistId: number,
  seen: number[],
  { providers, random }: DiscoveryOptions,
): Promise<Discovery> {
  const source = await findSource(db, artistId);
  if (!source) throw artistNotFound();
  const query = { id: artistId, byGenre: source.hasGenre, providers };
  let candidates = await findSimilarCandidates(db, { ...query, except: seen });
  if (candidates.length === 0) {
    candidates = await findSimilarCandidates(db, { ...query, except: [] });
  }
  if (candidates.length === 0) {
    throw new AppError(404, 'NO_SIMILAR', 'No similar artist found yet.');
  }
  return load(db, chooseSimilar(candidates, source.hasGenre, random), providers);
}

/** One artist, for links and lists. */
export async function openArtist(
  db: Queryable,
  id: number,
  { providers }: DiscoveryOptions,
): Promise<Discovery> {
  const discovery = await findDiscovery(db, id, providers);
  if (!discovery) throw artistNotFound();
  return discovery;
}

const artistNotFound = () => new AppError(404, 'NOT_FOUND', 'This artist is not available.');

async function load(db: Queryable, id: number, providers: ProviderName[]): Promise<Discovery> {
  const discovery = await findDiscovery(db, id, providers);
  if (!discovery) throw new Error(`Artist ${id} disappeared during the selection`);
  return discovery;
}

async function chooseScene(
  db: Queryable,
  countries: string[],
  genre: string | undefined,
  random: Random,
): Promise<string> {
  if (genre === undefined) return chooseOne(countries, random);
  const scenes = await findScenes(db, genre);
  const sum = (key: 'total' | 'inGenre') => scenes.reduce((all, scene) => all + scene[key], 0);
  return chooseCountry(
    scenes.filter((scene) => countries.includes(scene.code)),
    sum('inGenre') / sum('total'),
    random,
  );
}
