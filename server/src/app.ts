import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Config } from './config.ts';
import type { Pool } from './db/pool.ts';
import { errorHandler, notFound } from './middleware/errorHandler.ts';
import { sameOrigin } from './middleware/sameOrigin.ts';
import { createSession } from './middleware/session.ts';
import { createAdminRouter } from './modules/admin/admin.routes.ts';
import { createAuthRouter } from './modules/auth/auth.routes.ts';
import { createCollectionsRouter } from './modules/collections/collections.routes.ts';
import { createCountriesRouter } from './modules/countries/countries.routes.ts';
import { createArtistsRouter, createDiscoveryRouter } from './modules/discovery/discovery.routes.ts';
import type { Random } from './modules/discovery/selection.ts';
import { createFiltersRouter } from './modules/filters/filters.routes.ts';
import { createListensRouter } from './modules/listens/listens.routes.ts';
import { createMapRouter } from './modules/map/map.routes.ts';
import { createTracksRouter } from './modules/tracks/tracks.routes.ts';
import { createUsersRouter } from './modules/users/users.routes.ts';
import type { AudioProvider } from './providers/AudioProvider.ts';

export interface AppDependencies {
  pool: Pool;
  logger: Logger;
  config: Pick<Config, 'CLIENT_ORIGIN' | 'SESSION_SECRET'>;
  /** The active audio providers in their order. */
  providers: AudioProvider[];
  random?: Random;
}

export function createApp({
  pool,
  logger,
  config,
  providers,
  random = Math.random,
}: AppDependencies): Express {
  const app = express();
  app.use(pinoHttp({ logger, redact: ['req.headers.cookie', 'res.headers["set-cookie"]'] }));
  app.use(helmet());
  app.use(sameOrigin(config.CLIENT_ORIGIN));
  app.use(express.json({ limit: '100kb' }));

  const names = providers.map(({ name }) => name);
  app.use('/api/map', createMapRouter(pool));
  app.use('/api/filters', createFiltersRouter(pool, names));
  app.use('/api/countries', createCountriesRouter(pool, names));
  app.use('/api/tracks', createTracksRouter(pool, providers));
  app.use(createSession(pool, config.SESSION_SECRET, config.CLIENT_ORIGIN.startsWith('https:')));
  const options = { providers: names, random };
  app.use('/api/discoveries', createDiscoveryRouter(pool, options));
  app.use('/api/artists', createArtistsRouter(pool, options));
  app.use('/api/auth', createAuthRouter(pool));
  app.use('/api/me', createUsersRouter(pool));
  app.use('/api/listens', createListensRouter(pool));
  app.use('/api/collections', createCollectionsRouter(pool, names));
  app.use('/api/admin', createAdminRouter(pool, providers));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
