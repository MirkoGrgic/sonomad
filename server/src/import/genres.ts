import { withTransaction } from '../db/transaction.ts';
import { normaliseName } from '../lib/normaliseName.ts';
import type { ImportStep } from './context.ts';
import { loadGenreMap, loadMainGenres } from './genreData.ts';

/** Adds main genres, the mapped MusicBrainz genres and their aliases. Existing rows stay. */
export const genres: ImportStep = async ({ pool, log }) => {
  const mainGenres = loadMainGenres();
  const mapping = new Map(loadGenreMap(mainGenres).map((row) => [row.genre, row]));
  const mainByName = new Map(mainGenres.map((genre) => [normaliseName(genre.name), genre.slug]));

  const { rows: source } = await pool.query<{ gid: string; name: string; aliases: string[] }>(
    `select g.gid, g.name,
       coalesce(array_agg(a.name) filter (where a.name is not null), '{}') as aliases
     from mb.genre g left join mb.genre_alias a on a.genre = g.id
     group by g.gid, g.name`,
  );

  const subgenres: {
    gid: string;
    slug: string;
    name: string;
    main: string;
    region: string | null;
  }[] = [];
  const mainAliases = mainGenres.flatMap(({ slug, name, aliases }) =>
    [name, ...aliases].map((alias) => ({ alias: normaliseName(alias), slug })),
  );
  const subgenreAliases: { alias: string; slug: string }[] = [];
  const unmapped: string[] = [];
  for (const { gid, name, aliases } of source) {
    const key = normaliseName(name);
    const mainSlug = mainByName.get(key);
    const row = mapping.get(key);
    if (mainSlug) {
      mainAliases.push(...aliases.map((a) => ({ alias: normaliseName(a), slug: mainSlug })));
    } else if (row) {
      const slug = `mb-${gid}`;
      subgenres.push({ gid, slug, name, main: row.mainSlug, region: row.homeRegionSlug });
      subgenreAliases.push(...[name, ...aliases].map((a) => ({ alias: normaliseName(a), slug })));
    } else {
      unmapped.push(key);
    }
  }

  const added = await withTransaction(pool, async (client) => {
    const main = await client.query(
      `insert into genres (slug, name)
       select slug, name from jsonb_to_recordset($1::jsonb) as g (slug text, name text)
       on conflict (slug) do nothing`,
      [JSON.stringify(mainGenres)],
    );
    const sub = await client.query(
      `insert into genres (slug, name, parent_id, home_region_id, musicbrainz_gid)
       select s.slug, s.name, m.id, r.id, s.gid
       from jsonb_to_recordset($1::jsonb)
         as s (gid uuid, slug text, name text, main text, region text)
       join genres m on m.slug = s.main
       left join regions r on r.slug = s.region
       where not exists (select 1 from deleted_items d where d.kind = 'genre' and d.key = s.slug)
       on conflict do nothing`,
      [JSON.stringify(subgenres)],
    );
    // The exact name of a subgenre is more important than an alias of a main genre.
    const names = subgenres.map(({ name, slug }) => ({ alias: normaliseName(name), slug }));
    for (const aliases of [names, mainAliases, subgenreAliases]) {
      await client.query(
        `insert into genre_aliases (alias, genre_id)
         select distinct on (a.alias) a.alias, g.id
         from jsonb_to_recordset($1::jsonb) as a (alias text, slug text)
         join genres g on g.slug = a.slug
         where a.alias <> '' and not exists (
           select 1 from deleted_items d where d.kind = 'genre_alias' and d.key = a.alias)
         order by a.alias, g.id
         on conflict (alias) do nothing`,
        [JSON.stringify(aliases)],
      );
    }
    return { mainGenres: main.rowCount ?? 0, subgenres: sub.rowCount ?? 0 };
  });

  if (unmapped.length > 0) log(`Genres without a main genre: ${unmapped.join(', ')}`);
  return { ...added, unmapped: unmapped.length };
};
