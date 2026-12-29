import { ZodError } from 'zod';
import type { Pool } from '../db/pool.ts';
import { withTransaction } from '../db/transaction.ts';
import { normaliseName } from '../lib/normaliseName.ts';
import { saveProfile } from '../modules/artists/profiles.repository.ts';
import type { AudioProvider, ProviderArtist, ProviderCandidate } from '../providers/AudioProvider.ts';
import { ProviderError } from '../providers/http.ts';
import { createProviders } from '../providers/index.ts';
import {
  type AudioCandidate,
  findCandidates,
  findCountriesToMatch,
  findGenreAliases,
  findKnownNames,
  type MatchMethod,
  type MatchResult,
  saveCheck,
} from './audioRepository.ts';
import type { ImportStep } from './context.ts';
import { matchByName } from './matching.ts';
import { divideQuota, MAX_PUBLISHED_PER_COUNTRY } from './quotas.ts';

/** iTunes is searched by name only in countries with fewer matched artists, because of its limit. */
const SMALL_SCENE = 50;
const PARALLEL_ARTISTS = 12;
/** While one small country waits for iTunes, others use Deezer. */
const PARALLEL_COUNTRIES = 4;

/** So many failures one after another mean that the provider is down, not that a name is unusual. */
const MAX_FAILURES_IN_A_ROW = 25;

/** Finds the artists at the audio providers and stores up to 10 tracks. */
export const audio: ImportStep = async ({ pool, config, countries, provider, log }) => {
  const providers = createProviders(
    provider ? { ...config, AUDIO_PROVIDERS: [provider] } : config,
    { attempts: 6 },
  );
  const skip = createFailureGuard(log);
  const matcher = createMatcher(pool, providers, await findGenreAliases(pool), skip);
  const names = providers.map((item) => item.name);
  const stats = { countries: 0, playable: 0 };

  const codes = await findCountriesToMatch(pool, countries);
  await inParallel(codes, PARALLEL_COUNTRIES, async (country) => {
    const candidates = await findCandidates(pool, country, names, config.IMPORT_SEED);
    const playable = await matchCountry(candidates, matcher);
    log(`${country}: ${playable} of ${candidates.length} artists have a preview`);
    stats.countries += 1;
    stats.playable += playable;
  });
  return stats;
};

type FailureGuard = (artist: { name: string }, work: () => Promise<void>) => Promise<void>;

/**
 * Skips an artist whose request fails, so that one unusual name does not stop the import. No check
 * is saved, so the next run tries again.
 */
export function createFailureGuard(log: (message: string) => void): FailureGuard {
  let inARow = 0;
  return async (artist, work) => {
    try {
      await work();
      inARow = 0;
    } catch (error) {
      if (!(error instanceof ProviderError || error instanceof ZodError)) throw error;
      inARow += 1;
      if (inARow >= MAX_FAILURES_IN_A_ROW) throw error;
      log(`Skipped ${JSON.stringify(artist.name)}: ${error.message}`);
    }
  };
}

/** Tries one method for some artists and returns those that still have no tracks. */
type Matcher = Record<
  'byLink' | 'byName' | 'bySlowName',
  (artists: AudioCandidate[]) => Promise<AudioCandidate[]>
>;

export async function matchCountry(
  candidates: AudioCandidate[],
  matcher: Matcher,
): Promise<number> {
  const count = () => candidates.filter((artist) => artist.playable).length;
  // Matching adds genres, so the quotas differ after an interruption. A full country stays full.
  if (count() >= MAX_PUBLISHED_PER_COUNTRY) return count();

  const groups = Map.groupBy(candidates, (artist) => artist.primaryGenreId);
  const sizes = new Map([...groups].map(([genre, artists]) => [genre, artists.length]));
  const quotas = divideQuota(sizes, MAX_PUBLISHED_PER_COUNTRY);

  const open = [...groups].map(([genre, artists]) => ({
    need: quotas.get(genre)! - artists.filter((artist) => artist.playable).length,
    waiting: artists.filter((artist) => !artist.playable),
  }));
  const unmatched: AudioCandidate[] = [];
  for (;;) {
    // Artists without a preview are replaced by the next ones of the same group.
    const round = open.map((group) => ({
      group,
      artists: group.waiting.splice(0, Math.max(0, group.need)),
    }));
    const artists = round.flatMap((item) => item.artists);
    if (artists.length === 0) {
      // Some genres have too few artists with a preview. Others take their places.
      if (shareFreePlaces(open, MAX_PUBLISHED_PER_COUNTRY - count())) continue;
      break;
    }
    const left = await matcher.byName(await matcher.byLink(artists));
    const missing = new Set(left);
    for (const { group, artists: tried } of round) {
      group.need -= tried.filter((artist) => !missing.has(artist)).length;
    }
    unmatched.push(...left);
  }

  if (count() < SMALL_SCENE) await matcher.bySlowName(unmatched);
  return count();
}

/** Gives free places one by one to the groups that still have artists. False if there are none. */
function shareFreePlaces(groups: { need: number; waiting: unknown[] }[], free: number): boolean {
  const waiting = groups.filter((group) => group.waiting.length > 0);
  if (free <= 0 || waiting.length === 0) return false;
  for (const group of waiting) group.need = 0;
  for (let left = free; left > 0; ) {
    const open = waiting.filter((group) => group.need < group.waiting.length).slice(0, left);
    if (open.length === 0) break;
    for (const group of open) group.need += 1;
    left -= open.length;
  }
  return true;
}

function createMatcher(
  pool: Pool,
  providers: AudioProvider[],
  genreAliases: Map<string, { id: number; mainId: number }>,
  skip: FailureGuard,
): Matcher {
  const genreOf = (name: string | null) =>
    name === null ? undefined : genreAliases.get(normaliseName(name));

  async function save(
    artist: AudioCandidate,
    provider: AudioProvider,
    method: MatchMethod,
    found: ProviderArtist | undefined,
  ): Promise<void> {
    let result: MatchResult = 'none';
    if (found && found.tracks.length > 0) {
      const genre = genreOf(found.genre);
      const saved = await withTransaction(pool, (client) =>
        saveProfile(client, artist.id, provider.name, method, found, genre),
      );
      result = saved ? 'matched' : 'ambiguous';
    }
    await saveCheck(pool, artist.id, provider.name, method, result);
    artist.playable = result === 'matched';
  }

  const canTry = (artist: AudioCandidate, provider: AudioProvider, method: MatchMethod) =>
    !artist.playable && !artist.checked.has(`${provider.name}:${method}`);

  async function link(artists: AudioCandidate[], provider: AudioProvider): Promise<void> {
    const linked = artists.filter(
      (artist) => artist.links[provider.name] && canTry(artist, provider, 'link'),
    );
    // Batches of 30 fit one iTunes call, and keep an interrupted import from losing much work.
    const batches = Array.from({ length: Math.ceil(linked.length / 30) }, (_, index) =>
      linked.slice(index * 30, (index + 1) * 30),
    );
    const lookUp = async (batch: AudioCandidate[]) => {
      const found = await provider.lookupArtists(batch.map((a) => a.links[provider.name]!));
      for (const artist of batch) {
        await save(artist, provider, 'link', found.get(artist.links[provider.name]!));
      }
    };
    await inParallel(batches, 2, async (batch) => {
      try {
        await lookUp(batch);
      } catch (error) {
        if (!(error instanceof ProviderError || error instanceof ZodError)) throw error;
        // One by one, so that only the artist with the problem is skipped.
        for (const artist of batch) await skip(artist, () => lookUp([artist]));
      }
    });
  }

  async function search(artist: AudioCandidate, provider: AudioProvider): Promise<void> {
    const known = await findKnownNames(pool, artist);
    const candidates = await provider.searchArtist(artist.name);
    const match = matchByName(
      known,
      candidates,
      provider.name === 'itunes' ? (genre) => genreOf(genre)?.mainId : undefined,
    );
    if (match.result !== 'matched') {
      await saveCheck(pool, artist.id, provider.name, 'name', match.result);
      return;
    }
    await save(artist, provider, 'name', await withTracks(provider, match.candidate));
  }

  const named = (selected: AudioProvider[]) => async (artists: AudioCandidate[]) => {
    for (const provider of selected) {
      const waiting = artists.filter((artist) => canTry(artist, provider, 'name'));
      await inParallel(waiting, PARALLEL_ARTISTS, (artist) =>
        skip(artist, () => search(artist, provider)),
      );
    }
    return artists.filter((artist) => !artist.playable);
  };

  return {
    async byLink(artists) {
      for (const provider of providers) await link(artists, provider);
      return artists.filter((artist) => !artist.playable);
    },
    byName: named(providers.filter((provider) => provider.name !== 'itunes')),
    bySlowName: named(providers.filter((provider) => provider.name === 'itunes')),
  };
}

async function withTracks(
  provider: AudioProvider,
  { tracks, ...candidate }: ProviderCandidate,
): Promise<ProviderArtist | undefined> {
  if (tracks) return { ...candidate, tracks };
  return (await provider.lookupArtists([candidate.externalId])).get(candidate.externalId);
}

async function inParallel<T>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<void>,
): Promise<void> {
  const queue = items.values();
  const worker = async () => {
    for (const item of queue) await work(item);
  };
  await Promise.all(Array.from({ length: limit }, worker));
}
