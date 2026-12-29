import {
  type AdminArtist,
  type AdminArtists,
  adminArtistsQuerySchema,
  type AdminChallenge,
  type AdminChallenges,
  type AdminCountries,
  type AdminCountry,
  type AdminGenre,
  type AdminGenres,
  adminGenresQuerySchema,
  type AdminRegion,
  type AdminRegions,
  type AdminUser,
  adminUserChangeSchema,
  type AdminUsers,
  adminUsersQuerySchema,
  artistChangeSchema,
  artistCountrySchema,
  audioProfileRefSchema,
  type AudioProfileTracks,
  type AudioSearch,
  audioSearchQuerySchema,
  challengeChangeSchema,
  countryChangeSchema,
  countryCodeSchema,
  genreAliasSchema,
  genreChangeSchema,
  newArtistSchema,
  newChallengeSchema,
  newGenreSchema,
  type Preview,
  regionChangeSchema,
  regionNameSchema,
  type ReviewCounts,
  type ReviewItem,
  reviewKindSchema,
  reviewQuerySchema,
} from '@sonomad/shared';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { Pool } from '../../db/pool.ts';
import { requireAdmin } from '../../middleware/currentUser.ts';
import { validate } from '../../middleware/validate.ts';
import type { AudioProvider } from '../../providers/AudioProvider.ts';
import { findArtists } from './adminArtists.repository.ts';
import {
  addArtist,
  changeArtist,
  changeProfile,
  getArtist,
  removeArtist,
  removeTrack,
  resolveOrigin,
} from './adminArtists.service.ts';
import { findChallenges } from './adminChallenges.repository.ts';
import {
  addChallenge,
  changeChallenge,
  getChallenge,
  removeChallenge,
} from './adminChallenges.service.ts';
import { findCountries, requireCountry } from './adminCountries.repository.ts';
import { changeCountry } from './adminCountries.service.ts';
import { findGenres, findMainGenres } from './adminGenres.repository.ts';
import {
  addAlias,
  addGenre,
  changeGenre,
  getGenre,
  removeAlias,
  removeGenre,
} from './adminGenres.service.ts';
import { findRegions } from './adminRegions.repository.ts';
import { addRegion, changeRegion, getRegion, removeRegion } from './adminRegions.service.ts';
import { findUsers } from './adminUsers.repository.ts';
import { changeAccess } from './adminUsers.service.ts';
import { getPreview, loadProfile, searchProfiles } from './audioProfiles.service.ts';
import { countWaiting, findNext } from './review.repository.ts';

const idSchema = z.coerce.number().int().positive();
const idOf = (req: Request) => validate(idSchema, req.params.id);
const codeOf = (req: Request) => validate(countryCodeSchema, req.params.code);

type Created = Response<{ id: number }>;

export function createAdminController(pool: Pool, providers: AudioProvider[]) {
  return {
    artists: {
      list: async (req: Request, res: Response<AdminArtists>): Promise<void> => {
        const query = validate(adminArtistsQuerySchema, req.query);
        const { rows: artists, ...page } = await findArtists(pool, query);
        res.json({ artists, ...page });
      },
      show: async (req: Request, res: Response<AdminArtist>): Promise<void> => {
        res.json(await getArtist(pool, idOf(req)));
      },
      add: async (req: Request, res: Created): Promise<void> => {
        const artist = validate(newArtistSchema, req.body);
        res.status(201).json({ id: await addArtist(pool, providers, artist) });
      },
      change: async (req: Request, res: Response<AdminArtist>): Promise<void> => {
        res.json(await changeArtist(pool, idOf(req), validate(artistChangeSchema, req.body)));
      },
      remove: async (req: Request, res: Response): Promise<void> => {
        await removeArtist(pool, idOf(req));
        res.status(204).end();
      },
      changeProfile: async (req: Request, res: Response<AdminArtist>): Promise<void> => {
        const ref = validate(audioProfileRefSchema, req.body);
        res.json(await changeProfile(pool, providers, idOf(req), ref));
      },
      removeTrack: async (req: Request, res: Response<AdminArtist>): Promise<void> => {
        const trackId = validate(idSchema, req.params.trackId);
        res.json(await removeTrack(pool, idOf(req), trackId));
      },
    },
    audio: {
      search: async (req: Request, res: Response<AudioSearch>): Promise<void> => {
        const { q } = validate(audioSearchQuerySchema, req.query);
        res.json(await searchProfiles(pool, providers, q));
      },
      tracks: async (req: Request, res: Response<AudioProfileTracks>): Promise<void> => {
        const { provider, found } = await loadProfile(
          providers,
          validate(audioProfileRefSchema, req.params),
        );
        const { name } = provider;
        res.json({ tracks: found.tracks.map((track) => ({ ...track, provider: name })) });
      },
      preview: async (req: Request, res: Response<Preview>): Promise<void> => {
        const track = validate(audioProfileRefSchema, req.body);
        res.set('Cache-Control', 'no-store').json(await getPreview(providers, track));
      },
    },
    review: {
      counts: async (_req: Request, res: Response<ReviewCounts>): Promise<void> => {
        res.json(await countWaiting(pool));
      },
      next: async (req: Request, res: Response<ReviewItem>): Promise<void> => {
        const kind = validate(reviewKindSchema, req.params.kind);
        const { skip = [] } = validate(reviewQuerySchema, req.query);
        const id = await findNext(pool, kind, skip);
        res.json({ artist: id === undefined ? null : await getArtist(pool, id) });
      },
      resolve: async (req: Request, res: Response<AdminArtist>): Promise<void> => {
        const { countryCode } = validate(artistCountrySchema, req.body);
        res.json(await resolveOrigin(pool, idOf(req), countryCode));
      },
    },
    genres: {
      list: async (req: Request, res: Response<AdminGenres>): Promise<void> => {
        const query = validate(adminGenresQuerySchema, req.query);
        const [{ rows: genres, ...page }, mainGenres] = await Promise.all([
          findGenres(pool, query),
          findMainGenres(pool),
        ]);
        res.json({ genres, mainGenres, ...page });
      },
      show: async (req: Request, res: Response<AdminGenre>): Promise<void> => {
        res.json(await getGenre(pool, idOf(req)));
      },
      add: async (req: Request, res: Created): Promise<void> => {
        res.status(201).json({ id: await addGenre(pool, validate(newGenreSchema, req.body)) });
      },
      change: async (req: Request, res: Response<AdminGenre>): Promise<void> => {
        res.json(await changeGenre(pool, idOf(req), validate(genreChangeSchema, req.body)));
      },
      remove: async (req: Request, res: Response): Promise<void> => {
        await removeGenre(pool, idOf(req));
        res.status(204).end();
      },
      addAlias: async (req: Request, res: Response<AdminGenre>): Promise<void> => {
        const { alias } = validate(genreAliasSchema, req.body);
        res.json(await addAlias(pool, idOf(req), alias));
      },
      removeAlias: async (req: Request, res: Response<AdminGenre>): Promise<void> => {
        const { alias } = validate(genreAliasSchema, { alias: req.params.alias });
        res.json(await removeAlias(pool, idOf(req), alias));
      },
    },
    regions: {
      list: async (_req: Request, res: Response<AdminRegions>): Promise<void> => {
        res.json({ regions: await findRegions(pool) });
      },
      show: async (req: Request, res: Response<AdminRegion>): Promise<void> => {
        res.json(await getRegion(pool, idOf(req)));
      },
      add: async (req: Request, res: Created): Promise<void> => {
        const { name } = validate(regionNameSchema, req.body);
        res.status(201).json({ id: await addRegion(pool, name) });
      },
      change: async (req: Request, res: Response<AdminRegion>): Promise<void> => {
        res.json(await changeRegion(pool, idOf(req), validate(regionChangeSchema, req.body)));
      },
      remove: async (req: Request, res: Response): Promise<void> => {
        await removeRegion(pool, idOf(req));
        res.status(204).end();
      },
    },
    countries: {
      list: async (_req: Request, res: Response<AdminCountries>): Promise<void> => {
        res.json({ countries: await findCountries(pool) });
      },
      show: async (req: Request, res: Response<AdminCountry>): Promise<void> => {
        res.json(await requireCountry(pool, codeOf(req)));
      },
      change: async (req: Request, res: Response<AdminCountry>): Promise<void> => {
        res.json(await changeCountry(pool, codeOf(req), validate(countryChangeSchema, req.body)));
      },
    },
    challenges: {
      list: async (_req: Request, res: Response<AdminChallenges>): Promise<void> => {
        res.json({ challenges: await findChallenges(pool) });
      },
      show: async (req: Request, res: Response<AdminChallenge>): Promise<void> => {
        res.json(await getChallenge(pool, idOf(req)));
      },
      add: async (req: Request, res: Created): Promise<void> => {
        const challenge = validate(newChallengeSchema, req.body);
        res.status(201).json({ id: await addChallenge(pool, challenge) });
      },
      change: async (req: Request, res: Response<AdminChallenge>): Promise<void> => {
        const change = validate(challengeChangeSchema, req.body);
        res.json(await changeChallenge(pool, idOf(req), change));
      },
      remove: async (req: Request, res: Response): Promise<void> => {
        await removeChallenge(pool, idOf(req));
        res.status(204).end();
      },
    },
    users: {
      list: async (req: Request, res: Response<AdminUsers>): Promise<void> => {
        const query = validate(adminUsersQuerySchema, req.query);
        const { rows: users, ...page } = await findUsers(pool, query);
        res.json({ users, ...page });
      },
      change: async (req: Request, res: Response<AdminUser>): Promise<void> => {
        const { id: adminId } = await requireAdmin(pool, req);
        const change = validate(adminUserChangeSchema, req.body);
        res.json(await changeAccess(pool, adminId, idOf(req), change));
      },
    },
  };
}
