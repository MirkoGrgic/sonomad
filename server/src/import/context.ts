import type { Config } from '../config.ts';
import type { Pool } from '../db/pool.ts';

export interface ImportContext {
  config: Config;
  pool: Pool;
  log: (message: string) => void;
  /** Countries of a sample, or undefined for the whole world. */
  countries: string[] | undefined;
  /** Limits the audio step to one provider. */
  provider: 'deezer' | 'itunes' | undefined;
}

/** Returns numbers for the log and for `import_jobs.stats`. */
export type ImportStep = (context: ImportContext) => Promise<Record<string, number>>;
