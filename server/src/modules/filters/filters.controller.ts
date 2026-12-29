import { type FilterOptions, filtersSchema } from '@sonomad/shared';
import type { Request, Response } from 'express';
import type { Queryable } from '../../db/pool.ts';
import { validate } from '../../middleware/validate.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { getFilterOptions } from './filters.service.ts';

export function createFiltersController(db: Queryable, providers: ProviderName[]) {
  return {
    show: async (req: Request, res: Response<FilterOptions>): Promise<void> => {
      res.json(await getFilterOptions(db, validate(filtersSchema, req.query), providers));
    },
  };
}
