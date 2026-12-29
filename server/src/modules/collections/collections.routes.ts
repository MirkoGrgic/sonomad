import { Router } from 'express';
import type { Pool } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { createCollectionsController } from './collections.controller.ts';

export function createCollectionsRouter(db: Pool, providers: ProviderName[]): Router {
  const controller = createCollectionsController(db, providers);
  return Router()
    .get('/', controller.list)
    .post('/', controller.create)
    .get('/:id', controller.show)
    .patch('/:id', controller.rename)
    .delete('/:id', controller.delete)
    .put('/:id/artists/:artistId', controller.addArtist)
    .delete('/:id/artists/:artistId', controller.removeArtist);
}
