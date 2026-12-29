import type { Preview } from '@sonomad/shared';
import { type Request, type Response, Router } from 'express';
import { z } from 'zod';
import type { Queryable } from '../../db/pool.ts';
import { validate } from '../../middleware/validate.ts';
import type { AudioProvider } from '../../providers/AudioProvider.ts';
import { refreshPreview } from './tracks.service.ts';

const paramsSchema = z.object({ id: z.coerce.number().int().positive() });

export function createTracksRouter(db: Queryable, providers: AudioProvider[]): Router {
  return Router().post(
    '/:id/refresh-preview',
    async (req: Request, res: Response<Preview>): Promise<void> => {
      const { id } = validate(paramsSchema, req.params);
      const url = await refreshPreview(db, providers, id);
      res.set('Cache-Control', 'no-store').json({ url });
    },
  );
}
