import { publishCatalogue } from '../modules/artists/publishing.service.ts';
import type { ImportStep } from './context.ts';
import { divideQuota, MAX_PUBLISHED_PER_COUNTRY } from './quotas.ts';

/** Publishes at most 500 artists per country, divided between genres. */
export const publish: ImportStep = async ({ pool, config }) => {
  await publishCatalogue(pool, config.IMPORT_SEED, (artists) => {
    const groups = Map.groupBy(artists, (artist) => artist.primaryGenreId);
    const quotas = divideQuota(
      new Map([...groups].map(([genre, group]) => [genre, group.length])),
      MAX_PUBLISHED_PER_COUNTRY,
    );
    return [...groups].flatMap(([genre, group]) => group.slice(0, quotas.get(genre)));
  });
  const { rows } = await pool.query<{ status: string; count: number }>(
    'select status, count(*) from artists group by status order by status',
  );
  return Object.fromEntries(rows.map((row) => [row.status, row.count]));
};
