import { type ListenCompleted, listenStartSchema } from '@sonomad/shared';
import { type Request, type Response, Router } from 'express';
import { z } from 'zod';
import type { Pool } from '../../db/pool.ts';
import { requireUser } from '../../middleware/currentUser.ts';
import { validate } from '../../middleware/validate.ts';
import { completeListen, startListen } from './listens.service.ts';

const paramsSchema = z.object({ id: z.coerce.number().int().positive() });

export function createListensRouter(pool: Pool): Router {
  return Router()
    .post('/', async (req: Request, res: Response<{ listenId: number }>): Promise<void> => {
      const user = await requireUser(pool, req);
      const listen = validate(listenStartSchema, req.body);
      res.status(201).json({ listenId: await startListen(pool, user.id, listen) });
    })
    .post('/:id/complete', async (req: Request, res: Response<ListenCompleted>): Promise<void> => {
      const user = await requireUser(pool, req);
      const { id } = validate(paramsSchema, req.params);
      res.json(await completeListen(pool, user.id, id));
    });
}
