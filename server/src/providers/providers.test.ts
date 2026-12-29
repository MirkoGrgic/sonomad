import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createDeezer } from './deezer.ts';
import { createItunes } from './itunes.ts';
import { createRateLimiter } from './rateLimiter.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const free = { wait: () => Promise.resolve(), pause: () => {} };

/** Answers each call with the next response and records the addresses. */
function answers(...responses: (object | number)[]) {
  const urls: string[] = [];
  const send = ((url: URL) => {
    urls.push(url.toString());
    const next = responses.shift() ?? 500;
    return Promise.resolve(
      typeof next === 'number' ? new Response('', { status: next }) : Response.json(next),
    );
  }) as unknown as typeof fetch;
  return { urls, fetch: send };
}

/** Answers by the end of the path, for providers that send several calls at once. */
function routes(responses: Record<string, object>) {
  const urls: string[] = [];
  const send = ((url: URL) => {
    urls.push(url.pathname);
    const key = Object.keys(responses).find((path) => url.pathname.endsWith(path));
    return Promise.resolve(Response.json(key ? responses[key] : { data: [] }));
  }) as unknown as typeof fetch;
  return { urls, fetch: send };
}

const deezerArtist = {
  id: 27,
  name: 'Daft Punk',
  link: 'https://www.deezer.com/artist/27',
  picture_big: 'https://cdn-images.dzcdn.net/images/artist/638e/500x500-000000-80-0-0.jpg',
  nb_fan: 5264036,
};
const deezerTrack = (id: number, title: string, preview = 'https://cdnt-preview.dzcdn.net/a.mp3') => ({
  id,
  title,
  link: `https://www.deezer.com/track/${id}`,
  rank: 972797,
  preview,
  album: { cover_big: 'https://cdn-images.dzcdn.net/images/cover/1/500x500.jpg' },
});

test('Deezer keeps tracks with a preview and does not return its expiring address', async () => {
  const { fetch } = routes({
    '/artist/27': deezerArtist,
    '/top': { data: [deezerTrack(1, 'One'), deezerTrack(2, 'Two', ''), deezerTrack(3, 'ONE')] },
  });
  const artists = await createDeezer({ limiter: free, attempts: 1, fetch }).lookupArtists(['27']);
  expect(artists.get('27')).toEqual({
    externalId: '27',
    name: 'Daft Punk',
    url: 'https://www.deezer.com/artist/27',
    pictureUrl: deezerArtist.picture_big,
    genre: null,
    tracks: [
      {
        externalId: '1',
        title: 'One',
        coverUrl: 'https://cdn-images.dzcdn.net/images/cover/1/500x500.jpg',
        storeUrl: 'https://www.deezer.com/track/1',
        previewUrl: null,
      },
    ],
  });
});

test('Deezer returns at most 10 tracks and ignores the placeholder picture', async () => {
  const picture_big = 'https://cdn-images.dzcdn.net/images/artist//500x500-000000-80-0-0.jpg';
  const data = Array.from({ length: 25 }, (_, index) => deezerTrack(index, `Song ${index}`));
  const { urls, fetch } = routes({
    '/artist/27': { ...deezerArtist, picture_big },
    '/top': { data },
    '/albums': { data: [{ id: 5, genre_id: 152 }] },
  });
  const artists = await createDeezer({ limiter: free, attempts: 1, fetch }).lookupArtists(['27']);
  expect(artists.get('27')?.tracks).toHaveLength(10);
  expect(artists.get('27')?.pictureUrl).toBeNull();
  expect(urls).not.toContain('/album/5/tracks');
});

test('Deezer adds own tracks from albums when the top list is short, and gives the genre', async () => {
  const own = (id: number, title: string) => ({ ...deezerTrack(id, title), artist: { id: 27 } });
  const cover_big = 'https://cdn-images.dzcdn.net/images/cover/5/500x500.jpg';
  const { fetch } = routes({
    '/artist/27': deezerArtist,
    '/top': { data: [deezerTrack(1, 'One')] },
    '/albums': {
      data: [
        { id: 5, genre_id: 116, cover_big },
        { id: 6, genre_id: -1 },
        { id: 7, genre_id: 116 },
        { id: 8, genre_id: 152 },
      ],
    },
    '/album/5/tracks': {
      data: [own(1, 'One'), own(2, 'Two'), { ...deezerTrack(9, 'Guest'), artist: { id: 3 } }],
    },
    '/album/7/tracks': { data: [own(4, 'Four'), own(5, 'Five')] },
  });
  const artists = await createDeezer({ limiter: free, attempts: 1, fetch }).lookupArtists(['27']);
  const artist = artists.get('27')!;
  expect(artist.tracks.map((track) => track.title)).toEqual(['One', 'Four', 'Two', 'Five']);
  expect(artist.tracks[2]?.coverUrl).toBe(cover_big);
  expect(artist.genre).toBe('Rap');
});

test('Deezer reports a missing artist and a missing preview in a response with status 200', async () => {
  const missing = { error: { type: 'DataException', message: 'no data', code: 800 } };
  const { fetch } = answers(missing, missing, deezerTrack(1, 'One', ''), deezerTrack(1, 'One'));
  const deezer = createDeezer({ limiter: free, attempts: 1, fetch });
  expect((await deezer.lookupArtists(['1'])).size).toBe(0);
  expect(await deezer.refreshPreview('1')).toBeNull();
  expect(await deezer.refreshPreview('1')).toBeNull();
  expect(await deezer.refreshPreview('1')).toBe('https://cdnt-preview.dzcdn.net/a.mp3');
});

test('a call is repeated after the quota error of Deezer, and the limiter is paused', async () => {
  const pause = vi.fn();
  const { urls, fetch } = answers({ error: { code: 4 } }, { data: [deezerArtist] });
  const search = createDeezer({ limiter: { ...free, pause }, attempts: 2, fetch }).searchArtist('a b');
  await vi.runAllTimersAsync();
  expect(await search).toHaveLength(1);
  expect(pause).toHaveBeenCalled();
  expect(urls[1]).toBe('https://api.deezer.com/search/artist?q=a+b&limit=25');
});

test('a call waits as long as the service asks', async () => {
  const pause = vi.fn();
  let count = 0;
  const send = (() => {
    count += 1;
    return Promise.resolve(
      count === 1
        ? new Response('', { status: 429, headers: { 'Retry-After': '7' } })
        : Response.json({ data: [] }),
    );
  }) as unknown as typeof fetch;
  const options = { limiter: { ...free, pause }, attempts: 2, fetch: send };
  const search = createDeezer(options).searchArtist('a');
  await vi.runAllTimersAsync();
  await search;
  expect(pause.mock.calls).toEqual([[7000]]);
});

test('a provider that does not answer fails with ProviderError', async () => {
  const { urls, fetch } = answers(500, 500);
  const search = createDeezer({ limiter: free, attempts: 2, fetch }).searchArtist('a');
  const failure = expect(search).rejects.toMatchObject({ name: 'ProviderError' });
  await vi.runAllTimersAsync();
  await failure;
  expect(urls).toHaveLength(2);
});

const song = (trackId: number, artistId: number, trackName: string, previewUrl?: string) => ({
  wrapperType: 'track',
  kind: 'song',
  artistId,
  artistName: `Artist ${artistId}`,
  trackId,
  trackName,
  artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/a.jpg/100x100bb.jpg',
  previewUrl,
  primaryGenreName: 'Rock',
});

test('iTunes divides the songs of one call between artists', async () => {
  const { urls, fetch } = answers({
    results: [
      { wrapperType: 'artist', artistId: 1, artistName: 'A', primaryGenreName: 'Pop' },
      song(11, 1, 'One', 'https://audio-ssl.itunes.apple.com/1.m4a'),
      { wrapperType: 'artist', artistId: 2, artistName: 'B' },
      song(21, 2, 'Without a preview'),
      { wrapperType: 'collection' },
    ],
  });
  const itunes = createItunes({ limiter: free, attempts: 1, fetch, country: 'US' });
  const artists = await itunes.lookupArtists(['1', '2', '3']);
  expect(urls).toEqual([
    'https://itunes.apple.com/lookup?id=1%2C2%2C3&entity=song&limit=10&country=US',
  ]);
  expect([...artists.keys()]).toEqual(['1', '2']);
  expect(artists.get('1')).toMatchObject({
    genre: 'Pop',
    tracks: [
      {
        externalId: '11',
        previewUrl: 'https://audio-ssl.itunes.apple.com/1.m4a',
        coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/a.jpg/500x500bb.jpg',
      },
    ],
  });
  expect(artists.get('2')?.tracks).toEqual([]);
});

test('the limiter spreads calls over the period and respects a pause', async () => {
  const start = Date.now();
  const times: number[] = [];
  const limiter = createRateLimiter(2, 1000);
  const calls = Array.from({ length: 5 }, () =>
    limiter.wait().then(() => times.push(Date.now() - start)),
  );
  await vi.runAllTimersAsync();
  await Promise.all(calls);
  expect(times).toEqual([0, 0, 1000, 1000, 2000]);

  limiter.pause(5000);
  const paused = Date.now();
  const next = limiter.wait();
  await vi.runAllTimersAsync();
  await next;
  expect(Date.now() - paused).toBe(5000);
});

test('a name that Deezer refuses is not found, but a blocked app is an error', async () => {
  const refuse = (isRefused: (name: string | null) => boolean) =>
    createDeezer({
      limiter: free,
      attempts: 1,
      fetch: ((url: URL) =>
        Promise.resolve(
          isRefused(url.searchParams.get('q'))
            ? new Response('', { status: 403 })
            : Response.json({ data: [] }),
        )) as unknown as typeof fetch,
    });
  const name = "x'); DROP TABLE artists; --";
  await expect(refuse((q) => q === name).searchArtist(name)).resolves.toEqual([]);
  await expect(refuse(() => true).searchArtist(name)).rejects.toThrow('403');
});
