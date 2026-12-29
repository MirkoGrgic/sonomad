import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { migrate } from '../src/db/migrate.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Empties the test database and applies all migrations. */
export default async function setup(project: TestProject): Promise<void> {
  const envFile = fileURLToPath(new URL('../.env', import.meta.url));
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('TEST_DATABASE_URL is missing. Run "npm run db:setup" first.');
  }
  if (!new URL(databaseUrl).pathname.endsWith('_test')) {
    throw new Error('The name of the test database must end with "_test", because it is emptied.');
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('drop schema public cascade; create schema public;');
  } finally {
    await client.end();
  }
  await migrate(databaseUrl, { direction: 'up' });
  project.provide('databaseUrl', databaseUrl);
}
