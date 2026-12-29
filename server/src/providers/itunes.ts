import { z } from 'zod';
import type {
  AudioProvider,
  ProviderArtist,
  ProviderCandidate,
  ProviderTrack,
} from './AudioProvider.ts';
import { createJsonClient, type JsonClientOptions } from './http.ts';
import { selectTracks } from './tracks.ts';

const BASE = 'https://itunes.apple.com';
const ARTISTS_PER_CALL = 30;

const id = z.number().transform(String);

const songSchema = z.object({
  wrapperType: z.literal('track'),
  kind: z.literal('song'),
  artistId: id,
  artistName: z.string(),
  artistViewUrl: z.string().optional(),
  trackId: id,
  trackName: z.string(),
  trackViewUrl: z.string().optional(),
  artworkUrl100: z.string().optional(),
  previewUrl: z.string().optional(),
  primaryGenreName: z.string().optional(),
});
type Song = z.infer<typeof songSchema>;

const artistSchema = z.object({
  wrapperType: z.literal('artist'),
  artistId: id,
  artistName: z.string(),
  artistLinkUrl: z.string().optional(),
  primaryGenreName: z.string().optional(),
});

const responseSchema = z.object({
  results: z.array(z.union([songSchema, artistSchema, z.unknown().transform(() => null)])),
});

export interface ItunesOptions extends Pick<JsonClientOptions, 'limiter' | 'attempts' | 'fetch'> {
  country: string;
}

export function createItunes({ country, ...options }: ItunesOptions): AudioProvider {
  const get = createJsonClient({
    ...options,
    name: 'iTunes',
    // iTunes answers with 403 when the limit is reached.
    slowDownStatus: [403, 429],
    slowDownMs: 60_000,
  });

  async function call(path: 'lookup' | 'search', parameters: Record<string, string>) {
    const url = new URL(`${BASE}/${path}`);
    url.search = new URLSearchParams({ ...parameters, country }).toString();
    const { results } = responseSchema.parse(await get(url));
    return results.filter((result) => result !== null);
  }

  return {
    name: 'itunes',
    async lookupArtists(externalIds) {
      const found = new Map<string, ProviderArtist>();
      for (let start = 0; start < externalIds.length; start += ARTISTS_PER_CALL) {
        const ids = externalIds.slice(start, start + ARTISTS_PER_CALL);
        const results = await call('lookup', { id: ids.join(','), entity: 'song', limit: '10' });
        const songs = results.filter((result) => result.wrapperType === 'track');
        for (const artist of results) {
          if (artist.wrapperType !== 'artist') continue;
          found.set(artist.artistId, {
            externalId: artist.artistId,
            name: artist.artistName,
            url: artist.artistLinkUrl ?? null,
            pictureUrl: null,
            genre: artist.primaryGenreName ?? null,
            tracks: toTracks(songs.filter((song) => song.artistId === artist.artistId)),
          });
        }
      }
      return found;
    },
    async searchArtist(name) {
      const results = await call('search', {
        term: name,
        media: 'music',
        entity: 'song',
        attribute: 'artistTerm',
        limit: '25',
      });
      const songs = results.filter((result) => result.wrapperType === 'track');
      const byArtist = Map.groupBy(songs, (song) => song.artistId);
      return [...byArtist].map(
        ([externalId, own]): ProviderCandidate => ({
          externalId,
          name: own[0]!.artistName,
          url: own[0]!.artistViewUrl ?? null,
          pictureUrl: null,
          genre: own[0]!.primaryGenreName ?? null,
          tracks: toTracks(own),
        }),
      );
    },
    async refreshPreview(trackExternalId) {
      const results = await call('lookup', { id: trackExternalId });
      const song = results.find((result) => result.wrapperType === 'track');
      return song?.previewUrl ?? null;
    },
  };
}

function toTracks(songs: Song[]): ProviderTrack[] {
  return selectTracks(
    songs
      .filter((song) => song.previewUrl)
      .map((song) => ({
        externalId: song.trackId,
        title: song.trackName,
        // The address contains the size, and larger ones are available.
        coverUrl: song.artworkUrl100?.replace('100x100', '500x500') ?? null,
        storeUrl: song.trackViewUrl ?? null,
        previewUrl: song.previewUrl!,
      })),
  );
}
