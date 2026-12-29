import type { MapResponse } from '@sonomad/shared';
import type { Request, Response } from 'express';
import type { Queryable } from '../../db/pool.ts';
import { getMap } from './map.service.ts';

export function createMapController(db: Queryable) {
  return {
    show: async (_req: Request, res: Response<MapResponse>): Promise<void> => {
      res.json(await getMap(db));
    },
  };
}
