import type { AdminTrack, AudioProfileRef, Track } from '@sonomad/shared';

/**
 * The player knows tracks by a number. Tracks of a profile that is not saved have no ID in the
 * database, so it gets the ID of the provider, negative for iTunes.
 */
export const toPlayerTrack = ({ externalId, ...track }: AdminTrack): Track => ({
  ...track,
  id: Number(externalId) * (track.provider === 'itunes' ? -1 : 1),
});

export const fromPlayerId = (id: number): AudioProfileRef => ({
  provider: id < 0 ? 'itunes' : 'deezer',
  externalId: String(Math.abs(id)),
});
