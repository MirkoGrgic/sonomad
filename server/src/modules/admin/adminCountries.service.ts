import type { AdminCountry, CountryChange } from '@sonomad/shared';
import type { Pool } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import {
  replaceExtraRegions,
  requireCountry,
  saveCountryDescription,
  saveMainRegion,
} from './adminCountries.repository.ts';
import { findRegion } from './adminRegions.repository.ts';

export function changeCountry(
  pool: Pool,
  code: string,
  { description, regionId, extraRegionIds }: CountryChange,
): Promise<AdminCountry> {
  return withTransaction(pool, async (client) => {
    await requireCountry(client, code);
    if (description !== undefined) await saveCountryDescription(client, code, description);
    if (regionId !== undefined) {
      if ((await findRegion(client, regionId))?.kind !== 'main') {
        const message = 'Choose a main region.';
        throw new AppError(400, 'VALIDATION_ERROR', message, { regionId: message });
      }
      await saveMainRegion(client, code, regionId);
    }
    if (extraRegionIds) await replaceExtraRegions(client, code, extraRegionIds);
    return requireCountry(client, code);
  });
}
