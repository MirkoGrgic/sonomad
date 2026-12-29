import { z } from 'zod';
import {
  type AudioProvider,
  MAX_TRACKS,
  type ProviderArtist,
  type ProviderCandidate,
  type ProviderTrack,
} from './AudioProvider.ts';
import {
  createJsonClient,
  type JsonClientOptions,
  ProviderError,
  RequestDenied,
  TooManyRequests,
} from './http.ts';
import { selectTracks } from './tracks.ts';

const BASE = 'https://api.deezer.com';
const QUOTA_ERROR = 4;
const NOT_FOUND_ERROR = 800;

/** Albums that are read when the list of top tracks is short. */
const MAX_ALBUMS = 4;

/** Broad genres by ID, because Deezer translates the names. Unclear ones are left out. */
const genreNames: Record<number, string> = {
  2: 'African',
  75: 'Brazilian',
  81: 'Indian Pop',
  84: 'Country',
  85: 'Alternative',
  98: 'Classical',
  106: 'Electronic',
  113: 'Dance',
  116: 'Rap',
  129: 'Jazz',
  132: 'Pop',
  144: 'Reggae',
  152: 'Rock',
  153: 'Blues',
  165: 'R&B',
  169: 'Soul',
  197: 'Latin',
  464: 'Metal',
  466: 'Folk',
};

const id = z.number().transform(String);
const text = z.string().nullish();

const errorSchema = z.object({ error: z.object({ code: z.number().optional() }) });

// The responses also contain numbers of fans and ranks. They are left out on purpose.
const artistSchema = z.object({ id, name: z.string(), link: text, picture_big: text });
const trackSchema = z.object({
  id,
  title: z.string(),
  link: text,
  preview: text,
  artist: z.object({ id }).optional(),
  album: z.object({ cover_big: text }).optional(),
});
const albumSchema = z.object({ id, cover_big: text, genre_id: z.number().nullish() });
type Album = z.infer<typeof albumSchema>;

/** Errors arrive with status 200 and an `error` object. */
function check(body: unknown): void {
  const { success, data } = errorSchema.safeParse(body);
  if (!success || data.error.code === NOT_FOUND_ERROR) return;
  if (data.error.code === QUOTA_ERROR) throw new TooManyRequests('Deezer quota');
  throw new ProviderError(`Deezer answered with error ${data.error.code ?? 'without a code'}`);
}

const isMissing = (body: unknown) => errorSchema.safeParse(body).success;

export type DeezerOptions = Pick<JsonClientOptions, 'limiter' | 'attempts' | 'fetch'>;

export function createDeezer(options: DeezerOptions): AudioProvider {
  const get = createJsonClient({
    ...options,
    name: 'Deezer',
    slowDownStatus: [429],
    slowDownMs: 5000,
    check,
  });

  async function getArtist(externalId: string): Promise<ProviderArtist | undefined> {
    const path = `${BASE}/artist/${encodeURIComponent(externalId)}`;
    const body = await get(new URL(path));
    if (isMissing(body)) return undefined;
    const artist = toCandidate(artistSchema.parse(body));

    const [top, albums] = await Promise.all([
      getList(`${path}/top?limit=25`, trackSchema),
      getList(`${path}/albums?limit=50`, albumSchema),
    ]);
    let tracks = selectTracks(top.flatMap((track) => toTrack(track, track.album?.cover_big)));
    if (tracks.length < MAX_TRACKS) {
      // For less known artists the list of top tracks is often much shorter than their catalogue.
      const more = await Promise.all(
        albums.slice(0, MAX_ALBUMS).map((album) => getAlbumTracks(album, artist.externalId)),
      );
      tracks = selectTracks([...tracks, ...interleave(more)]);
    }
    return { ...artist, genre: mostFrequentGenre(albums), tracks };
  }

  async function getList<T>(url: string, schema: z.ZodType<T>): Promise<T[]> {
    const body = await get(new URL(url));
    return isMissing(body) ? [] : z.object({ data: z.array(schema) }).parse(body).data;
  }

  async function search(name: string) {
    const url = new URL(`${BASE}/search/artist`);
    url.search = new URLSearchParams({ q: name, limit: '25' }).toString();
    return z.object({ data: z.array(artistSchema) }).parse(await get(url)).data;
  }

  async function getAlbumTracks(album: Album, artistId: string): Promise<ProviderTrack[]> {
    const tracks = await getList(`${BASE}/album/${album.id}/tracks?limit=50`, trackSchema);
    // Compilations and duets also contain tracks of others.
    return tracks
      .filter((track) => track.artist?.id === artistId)
      .flatMap((track) => toTrack(track, album.cover_big));
  }

  return {
    name: 'deezer',
    async lookupArtists(externalIds) {
      const artists = await Promise.all(externalIds.map(getArtist));
      return new Map(artists.filter((a) => a !== undefined).map((a) => [a.externalId, a]));
    },
    async searchArtist(name) {
      try {
        return (await search(name)).map(toCandidate);
      } catch (error) {
        if (!(error instanceof RequestDenied)) throw error;
        // The firewall of Deezer refuses names that look like an attack. If a harmless search
        // fails too, Deezer blocks the app, and the error must not count as "not found".
        await search('music');
        return [];
      }
    },
    async refreshPreview(trackExternalId) {
      const body = await get(new URL(`${BASE}/track/${encodeURIComponent(trackExternalId)}`));
      return isMissing(body) ? null : trackSchema.parse(body).preview || null;
    },
  };
}

function toCandidate(artist: z.infer<typeof artistSchema>): ProviderCandidate {
  return {
    externalId: artist.id,
    name: artist.name,
    url: artist.link || null,
    // The placeholder of an artist without a picture has no image ID: ".../images/artist//500x500".
    pictureUrl:
      artist.picture_big && !artist.picture_big.includes('/artist//') ? artist.picture_big : null,
    genre: null,
  };
}

function toTrack(
  track: z.infer<typeof trackSchema>,
  cover: string | null | undefined,
): ProviderTrack[] {
  if (!track.preview) return [];
  return [
    {
      externalId: track.id,
      title: track.title,
      coverUrl: cover || null,
      storeUrl: track.link || null,
      previewUrl: null,
    },
  ];
}

/** The first track of every album, then the second one, and so on. */
function interleave<T>(lists: T[][]): T[] {
  const longest = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length: longest }, (_, index) =>
    lists.flatMap((list) => list.slice(index, index + 1)),
  ).flat();
}

function mostFrequentGenre(albums: Album[]): string | null {
  const names = albums.flatMap(({ genre_id: genre }) => genreNames[genre ?? 0] ?? []);
  const groups = [...Map.groupBy(names, (name) => name)];
  return groups.sort(([, a], [, b]) => b.length - a.length)[0]?.[0] ?? null;
}
