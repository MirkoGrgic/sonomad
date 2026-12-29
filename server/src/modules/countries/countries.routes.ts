import { Router } from 'express';
import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { createCountriesController } from './countries.controller.ts';

export function createCountriesRouter(db: Queryable, providers: ProviderName[]): Router {
  const controller = createCountriesController(db, providers);
  return Router().get('/:code', controller.show).get('/:code/artists', controller.artists);
}
