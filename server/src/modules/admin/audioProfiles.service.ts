import type { AudioProfile, AudioProfileRef, AudioSearch, Preview } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import { AppError } from '../../errors.ts';
import type { AudioProvider, ProviderArtist } from '../../providers/AudioProvider.ts';
import { findOwners } from './adminArtists.repository.ts';

const failure = (cause: unknown) =>
  new AppError(502, 'PROVIDER_ERROR', 'The audio provider did not answer. Try again.', {}, cause);

function findProvider(providers: AudioProvider[], name: string): AudioProvider {
  const provider = providers.find((item) => item.name === name);
  if (!provider) throw new AppError(404, 'NOT_FOUND', 'This audio provider is not active.');
  return provider;
}

/** Asks all active providers. One that fails does not hide the profiles of the other. */
export async function searchProfiles(
  db: Queryable,
  providers: AudioProvider[],
  name: string,
): Promise<AudioSearch> {
  const results = await Promise.allSettled(providers.map((item) => item.searchArtist(name)));
  const failed = results.filter((result) => result.status === 'rejected');
  if (failed.length === providers.length) throw failure(failed[0]?.reason);

  const profiles = await Promise.all(
    results.map(async (result, index): Promise<AudioProfile[]> => {
      if (result.status === 'rejected') return [];
      const provider = providers[index]!.name;
      const ids = result.value.map((profile) => profile.externalId);
      const owners = new Map(
        (await findOwners(db, provider, ids)).map(({ externalId, ...owner }) => [externalId, owner]),
      );
      return result.value.map(({ externalId, name: profileName, url, pictureUrl }) => ({
        provider,
        externalId,
        name: profileName,
        url,
        pictureUrl,
        usedBy: owners.get(externalId) ?? null,
      }));
    }),
  );
  return {
    profiles: profiles.flat(),
    failed: providers.filter((_, index) => results[index]!.status === 'rejected').map((p) => p.name),
  };
}

export async function loadProfile(
  providers: AudioProvider[],
  { provider: name, externalId }: AudioProfileRef,
): Promise<{ provider: AudioProvider; found: ProviderArtist }> {
  const provider = findProvider(providers, name);
  const profiles = await provider.lookupArtists([externalId]).catch((error: unknown) => {
    throw failure(error);
  });
  const found = profiles.get(externalId);
  if (!found) throw new AppError(404, 'NOT_FOUND', 'This profile does not exist any more.');
  return { provider, found };
}

/** For the tracks of profiles that are not saved yet. */
export async function getPreview(
  providers: AudioProvider[],
  { provider: name, externalId }: AudioProfileRef,
): Promise<Preview> {
  const provider = findProvider(providers, name);
  const url = await provider.refreshPreview(externalId).catch((error: unknown) => {
    throw failure(error);
  });
  if (!url) throw new AppError(404, 'NOT_FOUND', 'This track has no preview any more.');
  return { url };
}
