import { Router } from 'express';
import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { createFiltersController } from './filters.controller.ts';

export function createFiltersRouter(db: Queryable, providers: ProviderName[]): Router {
  return Router().get('/', createFiltersController(db, providers).show);
}
