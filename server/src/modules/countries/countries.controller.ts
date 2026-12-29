import {
  type CountryArtists,
  countryArtistsQuerySchema,
  countryCodeSchema,
  type CountryDetails,
} from '@sonomad/shared';
import type { Request, Response } from 'express';
import type { Queryable } from '../../db/pool.ts';
import { validate } from '../../middleware/validate.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import { getCountry, getCountryArtists } from './countries.service.ts';

export function createCountriesController(db: Queryable, providers: ProviderName[]) {
  return {
    show: async (req: Request, res: Response<CountryDetails>): Promise<void> => {
      res.json(await getCountry(db, validate(countryCodeSchema, req.params.code), providers));
    },
    artists: async (req: Request, res: Response<CountryArtists>): Promise<void> => {
      const code = validate(countryCodeSchema, req.params.code);
      const { page } = validate(countryArtistsQuerySchema, req.query);
      res.json(await getCountryArtists(db, code, page, providers));
    },
  };
}
