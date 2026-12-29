import { normaliseName } from '../lib/normaliseName.ts';

/** A row of the dump. Values use the escapes of the COPY text format, and `\N` means null. */
type Row = string[];

export interface MbTable {
  name: string;
  archive: 'mbdump.tar.bz2' | 'mbdump-derived.tar.bz2';
  /** Number of columns in the dump. A different number means that MusicBrainz changed its schema. */
  sourceColumns: number;
  /** Column definitions of our smaller table. */
  definition: string;
  /** Chooses the needed columns, or returns undefined to leave out the row. */
  pick: (row: Row) => Row | undefined;
}

const escapes: Record<string, string> = { '\\t': '\t', '\\n': '\n', '\\r': '\r', '\\\\': '\\' };
const unescapeValue = (value: string) =>
  value.includes('\\') ? value.replace(/\\[tnr\\]/g, (code) => escapes[code] ?? code) : value;
const escapeValue = (value: string) => value.replaceAll('\\', '\\\\');
const normalised = (value: string) => escapeValue(normaliseName(unescapeValue(value)));

const columns =
  (...indexes: number[]) =>
  (row: Row) =>
    indexes.map((index) => row[index]!);

const relationship = {
  sourceColumns: 9,
  definition: 'link int, entity0 int, entity1 int',
  pick: columns(1, 2, 3),
};

const LEGAL_NAME = '2';

const externalLinks: [kind: string, pattern: RegExp][] = [
  ['deezer', /^https?:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?artist\/(\d+)/],
  ['itunes', /^https?:\/\/(?:music|itunes)\.apple\.com\/.*?\/artist\/(?:.*\/)?(?:id)?(\d+)/],
  ['wikidata', /^https?:\/\/(?:www\.)?wikidata\.org\/(?:wiki|entity)\/(Q\d+)/],
];

/** Recognises the addresses that lead to an artist at a provider, or to a Wikidata entity. */
export function parseExternalLink(url: string): { kind: string; id: string } | undefined {
  for (const [kind, pattern] of externalLinks) {
    const id = pattern.exec(url)?.[1];
    if (id) return { kind, id };
  }
  return undefined;
}

export const mbTables: MbTable[] = [
  {
    name: 'artist',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 19,
    definition: `id int, gid uuid, name text, sort_name text, begin_year int, type int,
                 area int, begin_area int, normalised text`,
    pick: (row) => [...columns(0, 1, 2, 3, 4, 10, 11, 17)(row), normalised(row[2]!)],
  },
  {
    name: 'artist_alias',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 16,
    definition: 'artist int, name text, normalised text',
    // Artists are not known by their legal names, which would also collide with other people.
    pick: (row) =>
      row[6] === LEGAL_NAME ? undefined : [row[1]!, row[2]!, normalised(row[2]!)],
  },
  {
    name: 'artist_type',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 6,
    definition: 'id int, name text',
    pick: columns(0, 1),
  },
  {
    name: 'area',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 14,
    definition: 'id int, name text, type int',
    pick: columns(0, 2, 3),
  },
  {
    name: 'area_type',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 6,
    definition: 'id int, name text',
    pick: columns(0, 1),
  },
  {
    name: 'iso_3166_1',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 2,
    definition: 'area int, code text',
    pick: columns(0, 1),
  },
  { name: 'l_area_area', archive: 'mbdump.tar.bz2', ...relationship },
  { name: 'l_area_url', archive: 'mbdump.tar.bz2', ...relationship },
  { name: 'l_artist_url', archive: 'mbdump.tar.bz2', ...relationship },
  {
    name: 'link',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 11,
    definition: 'id int, link_type int, ended boolean',
    pick: columns(0, 1, 10),
  },
  {
    name: 'link_type',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 16,
    definition: 'id int, gid uuid, name text',
    pick: columns(0, 3, 6),
  },
  {
    name: 'url',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 5,
    definition: 'id int, kind text, external_id text',
    pick: (row) => {
      const link = parseExternalLink(row[2]!);
      return link && [row[0]!, link.kind, link.id];
    },
  },
  {
    name: 'genre',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 6,
    definition: 'id int, gid uuid, name text',
    pick: columns(0, 1, 2),
  },
  {
    name: 'genre_alias',
    archive: 'mbdump.tar.bz2',
    sourceColumns: 16,
    definition: 'genre int, name text',
    pick: columns(1, 2),
  },
  {
    name: 'tag',
    archive: 'mbdump-derived.tar.bz2',
    sourceColumns: 3,
    definition: 'id int, normalised text',
    pick: (row) => [row[0]!, normalised(row[1]!)],
  },
  {
    name: 'artist_tag',
    archive: 'mbdump-derived.tar.bz2',
    sourceColumns: 4,
    definition: 'artist int, tag int, count int',
    pick: columns(0, 1, 2),
  },
];

/** Converts one chunk of complete lines from the dump to lines for COPY. */
export function convertLines(table: MbTable, lines: string[]): string {
  let output = '';
  for (const line of lines) {
    const row = line.split('\t');
    if (row.length !== table.sourceColumns) {
      throw new Error(
        `Table ${table.name} has ${row.length} columns instead of ${table.sourceColumns}. ` +
          'Compare mbTables.ts with CreateTables.sql of the MusicBrainz server.',
      );
    }
    const picked = table.pick(row);
    if (picked) output += `${picked.join('\t')}\n`;
  }
  return output;
}
