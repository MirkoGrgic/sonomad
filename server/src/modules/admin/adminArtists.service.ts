import type { AdminArtist, ArtistChange, AudioProfileRef, NewArtist } from '@sonomad/shared';
import type { Pool, Queryable } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import { generateDescription } from '../../import/sentences.ts';
import { normaliseName } from '../../lib/normaliseName.ts';
import type { AudioProvider, ProviderArtist } from '../../providers/AudioProvider.ts';
import { saveProfile } from '../artists/profiles.repository.ts';
import { changeVisibility, refreshPublishing } from '../artists/publishing.service.ts';
import {
  clearProviderPicture,
  deleteArtist,
  deleteTrack,
  findArtist,
  findDescriptionFacts,
  findGenreByAlias,
  findOwners,
  insertArtist,
  markEdited,
  refreshPrimaryGenres,
  replaceGenres,
  saveDescription,
  updateArtist,
} from './adminArtists.repository.ts';
import { loadProfile } from './audioProfiles.service.ts';
import { requireCountry } from './adminCountries.repository.ts';

const missing = () => new AppError(404, 'NOT_FOUND', 'This artist does not exist.');

export async function getArtist(db: Queryable, id: number): Promise<AdminArtist> {
  const artist = await findArtist(db, id);
  if (!artist) throw missing();
  return artist;
}

/** Every change marks the artist as edited and applies the publishing rule. */
function edit(pool: Pool, id: number, work: (db: Queryable) => Promise<void>): Promise<AdminArtist> {
  return withTransaction(pool, async (client) => {
    if (!(await markEdited(client, id))) throw missing();
    await work(client);
    await refreshPublishing(client, [id]);
    return getArtist(client, id);
  });
}

export function changeArtist(
  pool: Pool,
  id: number,
  { genreIds, description, isHidden, ...values }: ArtistChange,
): Promise<AdminArtist> {
  return edit(pool, id, async (db) => {
    if (values.countryCode) await requireCountry(db, values.countryCode);
    await updateArtist(db, id, values);
    if (genreIds) {
      if ((await replaceGenres(db, id, genreIds)) !== genreIds.length) {
        throw new AppError(404, 'NOT_FOUND', 'One of the genres does not exist any more.');
      }
      await refreshPrimaryGenres(db, { artistIds: [id] });
    }
    if (description) await saveDescription(db, id, description, 'admin');
    else await describe(db, id, description === null);
    if (isHidden !== undefined) await changeVisibility(db, id, isHidden);
  });
}

/** Writes the generated sentence again, because its data may have changed. */
async function describe(db: Queryable, id: number, replaceText: boolean): Promise<void> {
  const { source, country, ...facts } = await findDescriptionFacts(db, id);
  if (!replaceText && source !== null && source !== 'generated') return;
  const text = country === null ? null : generateDescription({ ...facts, country });
  await saveDescription(db, id, text, 'generated');
}

/** The country decided in the review. The import may still find the tracks of the artist. */
export function resolveOrigin(pool: Pool, id: number, countryCode: string): Promise<AdminArtist> {
  return withTransaction(pool, async (client) => {
    await requireCountry(client, countryCode);
    await getArtist(client, id);
    await updateArtist(client, id, { countryCode });
    await describe(client, id, false);
    await refreshPublishing(client, [id]);
    return getArtist(client, id);
  });
}

async function saveChosenProfile(
  db: Queryable,
  id: number,
  provider: AudioProvider,
  found: ProviderArtist,
): Promise<void> {
  await clearProviderPicture(db, id);
  const genre = found.genre ? await findGenreByAlias(db, normaliseName(found.genre)) : undefined;
  if (await saveProfile(db, id, provider.name, 'admin', found, genre)) return;
  const [owner] = await findOwners(db, provider.name, [found.externalId]);
  throw new AppError(409, 'NAME_TAKEN', `${owner?.name ?? 'Another artist'} uses this profile.`);
}

/** Replaces the tracks with those of another profile. */
export async function changeProfile(
  pool: Pool,
  providers: AudioProvider[],
  id: number,
  ref: AudioProfileRef,
): Promise<AdminArtist> {
  await getArtist(pool, id);
  // The provider is asked before the transaction, so that no connection waits for it.
  const { provider, found } = await loadProfile(providers, ref);
  return edit(pool, id, (db) => saveChosenProfile(db, id, provider, found));
}

export async function addArtist(
  pool: Pool,
  providers: AudioProvider[],
  { countryCode, ...ref }: NewArtist,
): Promise<number> {
  await requireCountry(pool, countryCode);
  const { provider, found } = await loadProfile(providers, ref);
  return withTransaction(pool, async (client) => {
    const id = await insertArtist(client, { name: found.name, countryCode });
    await saveChosenProfile(client, id, provider, found);
    await refreshPublishing(client, [id]);
    return id;
  });
}

export function removeTrack(pool: Pool, id: number, trackId: number): Promise<AdminArtist> {
  return edit(pool, id, async (db) => {
    if (await deleteTrack(db, id, trackId)) return;
    throw new AppError(404, 'NOT_FOUND', 'This track does not exist.');
  });
}

export async function removeArtist(pool: Pool, id: number): Promise<void> {
  if (!(await withTransaction(pool, (client) => deleteArtist(client, id)))) throw missing();
}
