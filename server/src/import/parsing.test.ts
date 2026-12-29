import { expect, test } from 'vitest';
import { loadGeography } from '../db/geographyData.ts';
import type { AudioCandidate } from './audioRepository.ts';
import { matchCountry } from './audio.ts';
import { loadGenreMap, loadMainGenres } from './genreData.ts';
import { convertLines, mbTables, parseExternalLink } from './mbTables.ts';
import { firstString, itemIds, parseEntities } from './wikidataEntity.ts';
import { parseArticles, parseImages, readCredit } from './wikiPages.ts';

test.each([
  ['https://www.deezer.com/artist/27', 'deezer', '27'],
  ['https://www.deezer.com/en/artist/27', 'deezer', '27'],
  ['https://music.apple.com/gb/artist/5468295', 'itunes', '5468295'],
  ['https://itunes.apple.com/us/artist/daft-punk/id5468295', 'itunes', '5468295'],
  ['https://www.wikidata.org/wiki/Q185828', 'wikidata', 'Q185828'],
])('recognises %s', (url, kind, id) => {
  expect(parseExternalLink(url)).toEqual({ kind, id });
});

test('ignores links to albums and to other sites', () => {
  expect(parseExternalLink('https://www.deezer.com/album/27')).toBeUndefined();
  expect(parseExternalLink('https://music.apple.com/us/album/x/617154241')).toBeUndefined();
  expect(parseExternalLink('https://example.test/artist/27')).toBeUndefined();
});

const table = (name: string) => mbTables.find((item) => item.name === name)!;

test('converts lines of the dump and leaves out legal names', () => {
  const alias = (type: string) =>
    ['1', '7', 'Đorđe \\\\ X', '\\N', '0', '\\N', type, ...Array<string>(9).fill('\\N')].join('\t');
  expect(convertLines(table('artist_alias'), [alias('1'), alias('2')])).toBe(
    '7\tĐorđe \\\\ X\tdordex\n',
  );
});

test('stops when MusicBrainz changes a table', () => {
  expect(() => convertLines(table('tag'), ['1\trock'])).toThrow(/2 columns instead of 3/);
});

test('every mapped genre has a known region, and no genre is mapped twice', () => {
  const regions = new Set(loadGeography().regions.map((region) => region.slug));
  const mapping = loadGenreMap(loadMainGenres());
  expect(loadMainGenres()).toHaveLength(20);
  const unknown = mapping.filter((row) => row.homeRegionSlug && !regions.has(row.homeRegionSlug));
  expect(unknown).toEqual([]);
  const twice = mapping.filter(
    (row, index) =>
      mapping.findIndex((o) => o.genre === row.genre && o.mainSlug !== row.mainSlug) > index,
  );
  expect(twice).toEqual([]);
});

const claim = (value: unknown, rank = 'normal') => ({ rank, mainsnak: { datavalue: { value } } });

test('reads the best values of a Wikidata entity', () => {
  const entities = parseEntities({
    entities: {
      Q1: {
        id: 'Q1',
        claims: {
          P27: [claim({ id: 'Q36704' }), claim({ id: 'Q224' }, 'preferred')],
          P19: [claim({ id: 'Q1435' }, 'deprecated'), { rank: 'normal', mainsnak: {} }],
          P18: [claim('Photo.jpg')],
        },
      },
      Q2: { id: 'Q2', missing: '' },
    },
  });
  expect([...entities.keys()]).toEqual(['Q1']);
  const entity = entities.get('Q1')!;
  expect(itemIds(entity, 'P27')).toEqual(['Q224']);
  expect(itemIds(entity, 'P19')).toEqual([]);
  expect(firstString(entity, 'P18')).toBe('Photo.jpg');
});

test('follows redirects of Wikipedia and leaves out disambiguation pages', () => {
  const body = {
    query: {
      normalized: [{ from: 'music of x', to: 'Music of x' }],
      redirects: [{ from: 'Music of x', to: 'X music' }],
      pages: [
        { title: 'X music', extract: 'Text.' },
        { title: 'Georgia', extract: 'May refer to', pageprops: { disambiguation: '' } },
      ],
    },
  };
  expect([...parseArticles(body, ['music of x', 'Georgia', 'Missing'])]).toEqual([
    ['music of x', { text: 'Text.', url: 'https://en.wikipedia.org/wiki/X_music' }],
  ]);
});

test('reads author and licence of a picture as text', () => {
  const info = (license?: string) => [
    {
      thumburl: 'https://upload.wikimedia.org/a.jpg',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:A.jpg',
      extmetadata: {
        Artist: { value: '<a href="//x">Ana &amp; Ivo</a>' },
        ...(license ? { LicenseShortName: { value: license } } : {}),
      },
    },
  ];
  const pages = [
    { title: 'File:A b.jpg', imageinfo: info('CC BY-SA 4.0') },
    { title: 'File:C.jpg', imageinfo: info() },
  ];
  const body = { query: { normalized: [{ from: 'File:A_b.jpg', to: 'File:A b.jpg' }], pages } };
  const images = parseImages(body, ['A_b.jpg', 'C.jpg']);
  expect(images.size).toBe(1);
  expect(images.get('A_b.jpg')).toMatchObject({ credit: 'Ana & Ivo', license: 'CC BY-SA 4.0' });
});

test('writes the author of a picture once', () => {
  expect(readCredit('<i>Unknown author</i><span hidden>Unknown author</span>')).toBe(
    'Unknown author',
  );
  expect(readCredit('')).toBe('Unknown author');
});

const candidates = (count: number, primaryGenreId: number | null): AudioCandidate[] =>
  Array.from({ length: count }, (_, index) => ({
    id: index,
    mbid: '',
    name: `${primaryGenreId} ${index}`,
    primaryGenreId,
    links: {},
    playable: false,
    checked: new Set(),
  }));

/** Finds every second artist by name and counts the searched ones. */
function fakeMatcher() {
  const calls = { named: 0, slow: 0 };
  return {
    calls,
    byLink: (artists: AudioCandidate[]) => Promise.resolve(artists),
    byName: (artists: AudioCandidate[]) => {
      calls.named += artists.length;
      for (const artist of artists) artist.playable = artist.id % 2 === 0;
      return Promise.resolve(artists.filter((artist) => !artist.playable));
    },
    bySlowName: (artists: AudioCandidate[]) => {
      calls.slow += artists.length;
      return Promise.resolve(artists);
    },
  };
}

test('replaces artists without a preview until the limit of the country is reached', async () => {
  const matcher = fakeMatcher();
  expect(await matchCountry([...candidates(1800, 1), ...candidates(200, 2)], matcher)).toBe(500);
  expect(matcher.calls.named).toBeLessThan(1100);
  expect(matcher.calls.slow).toBe(0);
});

test('gives the places of genres that run out of artists to other genres', async () => {
  const matcher = fakeMatcher();
  // The second genre has only odd IDs, so none of its artists has a preview.
  const silent = candidates(1600, 2).filter((artist) => artist.id % 2 === 1);
  expect(await matchCountry([...candidates(1200, 1), ...silent], matcher)).toBe(500);
});

test('searches the slow provider only for a small scene', async () => {
  const matcher = fakeMatcher();
  expect(await matchCountry(candidates(60, null), matcher)).toBe(30);
  expect(matcher.calls.slow).toBe(30);
});
