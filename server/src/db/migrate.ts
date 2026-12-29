import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';

const dir = fileURLToPath(new URL('../../migrations', import.meta.url));

export interface MigrateOptions {
  direction: 'up' | 'down';
  /** Number of migrations. By default all when going up, and one when going down. */
  count?: number;
  log?: (message: string) => void;
}

/** Runs migrations in one transaction and returns their names. */
export async function migrate(databaseUrl: string, options: MigrateOptions): Promise<string[]> {
  const { direction, count, log = () => {} } = options;
  const migrations = await runner({
    databaseUrl,
    dir,
    direction,
    migrationsTable: 'migrations',
    log,
    ...(count === undefined ? {} : { count }),
  });
  return migrations.map((migration) => migration.name);
}
