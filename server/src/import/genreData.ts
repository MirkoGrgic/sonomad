import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { normaliseName } from '../lib/normaliseName.ts';

const seedFile = (name: string) =>
  readFileSync(new URL(`../../seeds/${name}`, import.meta.url), 'utf8');

const mainGenresSchema = z.array(
  z.strictObject({ slug: z.string(), name: z.string(), aliases: z.array(z.string()) }),
);

export type MainGenre = z.infer<typeof mainGenresSchema>[number];

export interface GenreMapping {
  /** Normalised MusicBrainz name. */
  genre: string;
  mainSlug: string;
  homeRegionSlug: string | null;
}

export function loadMainGenres(): MainGenre[] {
  return mainGenresSchema.parse(JSON.parse(seedFile('main-genres.json')));
}

/** Reads the mapping file. No value in it contains a comma or a quotation mark. */
export function loadGenreMap(mainGenres: MainGenre[]): GenreMapping[] {
  const slugs = new Map(mainGenres.map((genre) => [genre.name, genre.slug]));
  const [header, ...lines] = seedFile('genre-map.csv').trimEnd().split(/\r?\n/);
  if (header !== 'musicbrainz_genre,main_genre,home_region') {
    throw new Error('genre-map.csv has an unexpected header');
  }
  return lines.map((line) => {
    const [genre, main, region, ...rest] = line.split(',');
    const mainSlug = slugs.get(main ?? '');
    if (!genre || !mainSlug || region === undefined || rest.length > 0) {
      throw new Error(`genre-map.csv has a wrong line: ${line}`);
    }
    return { genre: normaliseName(genre), mainSlug, homeRegionSlug: region || null };
  });
}
