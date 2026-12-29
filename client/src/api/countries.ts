import {
  type CountryArtists,
  countryArtistsSchema,
  type CountryDetails,
  countryDetailsSchema,
} from '@sonomad/shared';
import { request } from './request.ts';

export function getCountry(code: string, signal: AbortSignal): Promise<CountryDetails> {
  return request(countryDetailsSchema, `/countries/${code}`, { signal });
}

export function getCountryArtists(
  code: string,
  page: number,
  signal: AbortSignal,
): Promise<CountryArtists> {
  return request(countryArtistsSchema, `/countries/${code}/artists?page=${page}`, { signal });
}
