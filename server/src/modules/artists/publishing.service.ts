import type { Pool, Queryable } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import {
  findPublishable,
  type PublishableArtist,
  setHidden,
  updateStatuses,
} from './publishing.repository.ts';

// Only this service may set the status "published".

/** Applies the publishing rule to artists after a change by an administrator. */
export function refreshPublishing(db: Queryable, artistIds: number[]): Promise<void> {
  return updateStatuses(db, { ids: artistIds, withheld: [] });
}

/** A shown artist gets the status that follows from the data. */
export async function changeVisibility(
  db: Queryable,
  artistId: number,
  isHidden: boolean,
): Promise<void> {
  await setHidden(db, artistId, isHidden);
  if (!isHidden) await refreshPublishing(db, [artistId]);
}

/**
 * Applies the publishing rule to the whole catalogue after an import. `selectForCountry` returns
 * the artists that stay within the limit of one country.
 */
export function publishCatalogue(
  pool: Pool,
  seed: string,
  selectForCountry: (artists: PublishableArtist[]) => PublishableArtist[],
): Promise<void> {
  return withTransaction(pool, async (client) => {
    const artists = await findPublishable(client, seed);
    const selected = new Set(
      [...Map.groupBy(artists, (artist) => artist.countryCode).values()].flatMap(selectForCountry),
    );
    const withheld = artists.filter((artist) => !selected.has(artist)).map((artist) => artist.id);
    await updateStatuses(client, { ids: null, withheld });
  });
}
