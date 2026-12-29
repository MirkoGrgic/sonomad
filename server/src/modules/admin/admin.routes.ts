import { Router } from 'express';
import type { Pool } from '../../db/pool.ts';
import { requireAdmin } from '../../middleware/currentUser.ts';
import type { AudioProvider } from '../../providers/AudioProvider.ts';
import { createAdminController } from './admin.controller.ts';

/** Every route needs an administrator. */
export function createAdminRouter(pool: Pool, providers: AudioProvider[]): Router {
  const { artists, audio, review, genres, regions, countries, challenges, users } =
    createAdminController(pool, providers);
  return Router()
    .use(async (req, _res, next) => {
      await requireAdmin(pool, req);
      next();
    })
    .get('/artists', artists.list)
    .post('/artists', artists.add)
    .get('/artists/:id', artists.show)
    .patch('/artists/:id', artists.change)
    .delete('/artists/:id', artists.remove)
    .put('/artists/:id/tracks', artists.changeProfile)
    .delete('/artists/:id/tracks/:trackId', artists.removeTrack)
    .get('/audio-search', audio.search)
    .get('/audio-profiles/:provider/:externalId', audio.tracks)
    .post('/audio-previews', audio.preview)
    .get('/review', review.counts)
    .get('/review/:kind', review.next)
    .post('/review/:id/resolve', review.resolve)
    .get('/genres', genres.list)
    .post('/genres', genres.add)
    .get('/genres/:id', genres.show)
    .patch('/genres/:id', genres.change)
    .delete('/genres/:id', genres.remove)
    .post('/genres/:id/aliases', genres.addAlias)
    .delete('/genres/:id/aliases/:alias', genres.removeAlias)
    .get('/regions', regions.list)
    .post('/regions', regions.add)
    .get('/regions/:id', regions.show)
    .patch('/regions/:id', regions.change)
    .delete('/regions/:id', regions.remove)
    .get('/countries', countries.list)
    .get('/countries/:code', countries.show)
    .patch('/countries/:code', countries.change)
    .get('/challenges', challenges.list)
    .post('/challenges', challenges.add)
    .get('/challenges/:id', challenges.show)
    .patch('/challenges/:id', challenges.change)
    .delete('/challenges/:id', challenges.remove)
    .get('/users', users.list)
    .patch('/users/:id', users.change);
}
