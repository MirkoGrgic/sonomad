import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import pg from 'pg';
import { loadDatabaseUrl } from '../config.ts';
import { runCli } from '../lib/runCli.ts';
import { askSecret } from '../lib/terminal.ts';

/**
 * One-time setup: creates server/.env, the database user and both databases.
 * It needs the password of the PostgreSQL administrator, which it does not store.
 * It is safe to repeat and never deletes anything.
 */
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
const exampleFile = fileURLToPath(new URL('../../.env.example', import.meta.url));

await runCli(async () => {
  if (!existsSync(envFile)) {
    writeFileSync(envFile, createEnvFile(readFileSync(exampleFile, 'utf8')));
    console.log('Created server/.env with random secrets.');
  }

  const env = parseEnv(readFileSync(envFile, 'utf8'));
  const main = new URL(loadDatabaseUrl(env));
  const databases = [databaseName(main)];
  if (env.TEST_DATABASE_URL) {
    const test = new URL(env.TEST_DATABASE_URL);
    if (test.host !== main.host || test.username !== main.username) {
      throw new Error('TEST_DATABASE_URL must use the same server and user as DATABASE_URL.');
    }
    databases.push(databaseName(test));
  }

  const adminUser = process.env.PGUSER ?? 'postgres';
  const client = new pg.Client({
    host: main.hostname,
    port: Number(main.port || 5432),
    user: adminUser,
    password: process.env.PGPASSWORD ?? (await askPassword(adminUser)),
    database: 'postgres',
  });
  await client.connect();
  try {
    const user = decodeURIComponent(main.username);
    if (user === adminUser) throw new Error('DATABASE_URL must not use the administrator account.');
    await createUser(client, user, decodeURIComponent(main.password));
    for (const name of databases) await createDatabase(client, name, user);
  } finally {
    await client.end();
  }
  console.log('Done. Next: npm run db:migrate, then npm run db:seed.');
});

function createEnvFile(example: string): string {
  const password = randomBytes(18).toString('base64url');
  return example
    .replaceAll('sonomad:password@', `sonomad:${password}@`)
    .replace('replace-with-long-random-text', randomBytes(48).toString('base64url'));
}

function databaseName(url: URL): string {
  return decodeURIComponent(url.pathname.slice(1));
}

async function createUser(client: pg.Client, name: string, password: string): Promise<void> {
  const { rowCount } = await client.query('select 1 from pg_roles where rolname = $1', [name]);
  const verb = rowCount ? 'alter' : 'create';
  // The password is set every time, so that it always matches server/.env.
  await client.query(
    `${verb} role ${pg.escapeIdentifier(name)} login password ${pg.escapeLiteral(password)}`,
  );
  console.log(rowCount ? `User ${name} already exists.` : `Created user ${name}.`);
}

async function createDatabase(client: pg.Client, name: string, owner: string): Promise<void> {
  const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name]);
  if (rowCount) {
    console.log(`Database ${name} already exists.`);
    return;
  }
  // ICU sorts names in every script the same way on every computer.
  await client.query(
    `create database ${pg.escapeIdentifier(name)} owner ${pg.escapeIdentifier(owner)}
     template template0 encoding 'UTF8' locale_provider icu icu_locale 'en-US'`,
  );
  console.log(`Created database ${name}.`);
}

function askPassword(user: string): Promise<string> {
  if (!process.stdin.isTTY) throw new Error('Run this command in a terminal, or set PGPASSWORD.');
  return askSecret(`Password of the PostgreSQL user "${user}": `);
}
