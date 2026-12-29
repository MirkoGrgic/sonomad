import { parseArgs } from 'node:util';
import { countryCodeSchema } from '@sonomad/shared';
import { z } from 'zod';
import { loadConfig } from '../config.ts';
import { createPool } from '../db/pool.ts';
import { runCli } from '../lib/runCli.ts';
import { artists } from './artists.ts';
import { audio } from './audio.ts';
import type { ImportContext, ImportStep } from './context.ts';
import { genres } from './genres.ts';
import { geo } from './geo.ts';
import { recordJob } from './jobs.ts';
import { mbLoad } from './mbLoad.ts';
import { origin } from './origin.ts';
import { publish } from './publish.ts';
import { report } from './report.ts';
import { texts } from './texts.ts';

const steps: Record<string, ImportStep> = {
  'mb:load': mbLoad,
  geo,
  genres,
  artists,
  origin,
  audio,
  texts,
  publish,
  report,
};

const optionsSchema = z.object({
  countries: z
    .string()
    .transform((value) => value.split(','))
    .pipe(z.array(countryCodeSchema))
    .optional(),
  provider: z.enum(['deezer', 'itunes']).optional(),
});

// Usage: npm run import -- <step> [--countries=RS,ML] [--provider=itunes]
await runCli(async () => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { countries: { type: 'string' }, provider: { type: 'string' } },
  });
  const [name = ''] = positionals;
  const selected = name === 'all' ? Object.keys(steps) : [name];
  if (positionals.length !== 1 || (name !== 'all' && !Object.hasOwn(steps, name))) {
    throw new Error(`Choose one step: ${Object.keys(steps).join(', ')} or all.`);
  }
  const options = optionsSchema.parse(values);

  const config = loadConfig();
  const pool = createPool(config.DATABASE_URL);
  const log = (message: string) =>
    console.log(`${new Date().toLocaleTimeString('en-GB')} ${message}`);
  const context: ImportContext = {
    config,
    pool,
    log,
    countries: options.countries,
    provider: options.provider,
  };

  try {
    for (const step of selected) {
      log(`Step ${step}`);
      const stats = await recordJob(pool, step, () => steps[step]!(context));
      log(`Finished ${step}: ${JSON.stringify(stats)}`);
    }
  } finally {
    await pool.end();
  }
});
