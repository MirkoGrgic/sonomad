import { z } from 'zod';
import { providerNames } from './providers/AudioProvider.ts';

const databaseUrl = z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres:// address' });
const count = z.coerce.number().int().positive();

const configSchema = z.object({
  DATABASE_URL: databaseUrl,
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CLIENT_ORIGIN: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),
  SESSION_SECRET: z.string().min(32, 'must have at least 32 characters'),
  AUDIO_PROVIDERS: z
    .string()
    .default('deezer,itunes')
    .transform((value) => value.split(',').map((name) => name.trim()))
    .pipe(
      z
        .array(z.enum(providerNames, `must list ${providerNames.join(' or ')}`))
        .min(1)
        .refine((names) => new Set(names).size === names.length, 'must not repeat a provider'),
    ),
  DEEZER_CALLS_PER_5_SECONDS: count.default(40),
  ITUNES_CALLS_PER_MINUTE: count.default(18),
  ITUNES_COUNTRY: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .default('US'),
  IMPORT_SEED: z.string().min(1).default('sonomad-1'),
  MB_DUMP_DIR: z.string().optional(),
  CONTACT_URL: z.url().optional(),
});

export type Config = z.infer<typeof configSchema>;
type Environment = Record<string, string | undefined>;

export class ConfigError extends Error {
  override name = 'ConfigError';
}

function parse<T>(schema: z.ZodType<T>, env: Environment): T {
  // An empty value in .env means the same as a missing one.
  const filled = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const result = schema.safeParse(filled);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => {
    const name = String(issue.path[0]);
    return `  ${name}: ${filled[name] === undefined ? 'is missing' : issue.message}`;
  });
  throw new ConfigError(
    `Check these variables in server/.env:\n${problems.join('\n')}\n` +
      'See server/.env.example, or run "npm run db:setup" to create the file.',
  );
}

export function loadConfig(env: Environment = process.env): Config {
  return parse(configSchema, env);
}

/** For commands that work only with the database. */
export function loadDatabaseUrl(env: Environment = process.env): string {
  return parse(configSchema.pick({ DATABASE_URL: true }), env).DATABASE_URL;
}
