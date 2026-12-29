import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Queryable } from '../../db/pool.ts';
import { AppError } from '../../errors.ts';
import { createDiscoveryController } from './discovery.controller.ts';
import type { DiscoveryOptions } from './discovery.service.ts';

export function createDiscoveryRouter(db: Queryable, options: DiscoveryOptions): Router {
  const controller = createDiscoveryController(db, options);
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: () => {
      throw new AppError(429, 'RATE_LIMITED', 'Too many requests. Wait a minute and try again.');
    },
  });
  return Router()
    .post('/', limit, controller.create)
    .post('/similar', limit, controller.similar);
}

/** Opens an artist from a link or a list. */
export function createArtistsRouter(db: Queryable, options: DiscoveryOptions): Router {
  return Router().get('/:id', createDiscoveryController(db, options).open);
}
