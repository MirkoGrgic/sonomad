import { Router } from 'express';
import type { Queryable } from '../../db/pool.ts';
import { createMapController } from './map.controller.ts';

export function createMapRouter(db: Queryable): Router {
  const controller = createMapController(db);
  return Router().get('/', controller.show);
}
