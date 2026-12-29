import {
  type AdminArtist,
  adminArtistSchema,
  type AdminArtists,
  adminArtistsSchema,
  type AdminChallenge,
  adminChallengeSchema,
  type AdminChallenges,
  adminChallengesSchema,
  type AdminCountries,
  adminCountriesSchema,
  type AdminCountry,
  adminCountrySchema,
  type AdminGenre,
  type AdminGenres,
  adminGenreSchema,
  adminGenresSchema,
  type AdminRegion,
  type AdminRegions,
  adminRegionSchema,
  adminRegionsSchema,
  type AdminUserChange,
  type AdminUsers,
  adminUsersSchema,
  type ArtistChange,
  type AudioProfileRef,
  type AudioProfileTracks,
  audioProfileTracksSchema,
  type AudioSearch,
  audioSearchSchema,
  type ChallengeChange,
  type CountryChange,
  createdSchema,
  type GenreChange,
  type NewArtist,
  type NewChallenge,
  type NewGenre,
  previewSchema,
  type RegionChange,
  type ReviewCounts,
  reviewCountsSchema,
  type ReviewItem,
  reviewItemSchema,
  type ReviewKind,
} from '@sonomad/shared';
import { z } from 'zod';
import { json, request } from './request.ts';

const nothing = z.undefined();
const path = (...parts: (string | number)[]) =>
  `/admin/${parts.map((part) => encodeURIComponent(part)).join('/')}`;

/** Values that are not chosen are left out of the address. */
function query(values: Record<string, string | number | undefined>): string {
  const chosen = Object.entries(values).filter(([, value]) => value !== undefined && value !== '');
  const text = new URLSearchParams(chosen.map(([key, value]) => [key, String(value)])).toString();
  return text && `?${text}`;
}

export type ListQuery = Record<string, string | number | undefined>;

export const getArtists = (list: ListQuery, signal: AbortSignal): Promise<AdminArtists> =>
  request(adminArtistsSchema, path('artists') + query(list), { signal });
export const getArtist = (id: number, signal: AbortSignal): Promise<AdminArtist> =>
  request(adminArtistSchema, path('artists', id), { signal });
export const addArtist = async (artist: NewArtist): Promise<number> =>
  (await request(createdSchema, path('artists'), json('POST', artist))).id;
export const changeArtist = (id: number, change: ArtistChange): Promise<AdminArtist> =>
  request(adminArtistSchema, path('artists', id), json('PATCH', change));
export const deleteArtist = (id: number): Promise<undefined> =>
  request(nothing, path('artists', id), json('DELETE'));
export const changeProfile = (id: number, profile: AudioProfileRef): Promise<AdminArtist> =>
  request(adminArtistSchema, path('artists', id, 'tracks'), json('PUT', profile));
export const deleteTrack = (id: number, trackId: number): Promise<AdminArtist> =>
  request(adminArtistSchema, path('artists', id, 'tracks', trackId), json('DELETE'));

export const searchProfiles = (q: string, signal: AbortSignal): Promise<AudioSearch> =>
  request(audioSearchSchema, path('audio-search') + query({ q }), { signal });
export const getProfileTracks = (
  { provider, externalId }: AudioProfileRef,
  signal: AbortSignal,
): Promise<AudioProfileTracks> =>
  request(audioProfileTracksSchema, path('audio-profiles', provider, externalId), { signal });
export const getAudioPreview = async (track: AudioProfileRef): Promise<string> =>
  (await request(previewSchema, path('audio-previews'), json('POST', track))).url;

export const getReviewCounts = (signal: AbortSignal): Promise<ReviewCounts> =>
  request(reviewCountsSchema, path('review'), { signal });
export const getReviewItem = (
  kind: ReviewKind,
  skipped: number[],
  signal: AbortSignal,
): Promise<ReviewItem> =>
  request(reviewItemSchema, path('review', kind) + query({ skip: skipped.join(',') }), { signal });
export const resolveOrigin = (id: number, countryCode: string): Promise<AdminArtist> =>
  request(adminArtistSchema, path('review', id, 'resolve'), json('POST', { countryCode }));

export const getGenres = (list: ListQuery, signal: AbortSignal): Promise<AdminGenres> =>
  request(adminGenresSchema, path('genres') + query(list), { signal });
export const getGenre = (id: number, signal: AbortSignal): Promise<AdminGenre> =>
  request(adminGenreSchema, path('genres', id), { signal });
export const addGenre = async (genre: NewGenre): Promise<number> =>
  (await request(createdSchema, path('genres'), json('POST', genre))).id;
export const changeGenre = (id: number, change: GenreChange): Promise<AdminGenre> =>
  request(adminGenreSchema, path('genres', id), json('PATCH', change));
export const deleteGenre = (id: number): Promise<undefined> =>
  request(nothing, path('genres', id), json('DELETE'));
export const addAlias = (id: number, alias: string): Promise<AdminGenre> =>
  request(adminGenreSchema, path('genres', id, 'aliases'), json('POST', { alias }));
export const deleteAlias = (id: number, alias: string): Promise<AdminGenre> =>
  request(adminGenreSchema, path('genres', id, 'aliases', alias), json('DELETE'));

export const getRegions = (signal: AbortSignal): Promise<AdminRegions> =>
  request(adminRegionsSchema, path('regions'), { signal });
export const getRegion = (id: number, signal: AbortSignal): Promise<AdminRegion> =>
  request(adminRegionSchema, path('regions', id), { signal });
export const addRegion = async (name: string): Promise<number> =>
  (await request(createdSchema, path('regions'), json('POST', { name }))).id;
export const changeRegion = (id: number, change: RegionChange): Promise<AdminRegion> =>
  request(adminRegionSchema, path('regions', id), json('PATCH', change));
export const deleteRegion = (id: number): Promise<undefined> =>
  request(nothing, path('regions', id), json('DELETE'));

export const getCountries = (signal: AbortSignal): Promise<AdminCountries> =>
  request(adminCountriesSchema, path('countries'), { signal });
export const getCountry = (code: string, signal: AbortSignal): Promise<AdminCountry> =>
  request(adminCountrySchema, path('countries', code), { signal });
export const changeCountry = (code: string, change: CountryChange): Promise<AdminCountry> =>
  request(adminCountrySchema, path('countries', code), json('PATCH', change));

export const getChallenges = (signal: AbortSignal): Promise<AdminChallenges> =>
  request(adminChallengesSchema, path('challenges'), { signal });
export const getChallenge = (id: number, signal: AbortSignal): Promise<AdminChallenge> =>
  request(adminChallengeSchema, path('challenges', id), { signal });
export const addChallenge = async (challenge: NewChallenge): Promise<number> =>
  (await request(createdSchema, path('challenges'), json('POST', challenge))).id;
export const changeChallenge = (id: number, change: ChallengeChange): Promise<AdminChallenge> =>
  request(adminChallengeSchema, path('challenges', id), json('PATCH', change));
export const deleteChallenge = (id: number): Promise<undefined> =>
  request(nothing, path('challenges', id), json('DELETE'));

export const getUsers = (list: ListQuery, signal: AbortSignal): Promise<AdminUsers> =>
  request(adminUsersSchema, path('users') + query(list), { signal });
export const changeUserAccess = (id: number, change: AdminUserChange): Promise<unknown> =>
  request(z.unknown(), path('users', id), json('PATCH', change));
