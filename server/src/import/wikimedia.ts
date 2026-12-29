import type { Config } from '../config.ts';
import { createJsonClient, type JsonClient } from '../providers/http.ts';
import { createRateLimiter } from '../providers/rateLimiter.ts';

/** One request at a time for Wikidata, Wikipedia and Commons, as Wikimedia asks. */
export function createWikimediaClient(config: Config): JsonClient {
  return createJsonClient({
    name: 'Wikimedia',
    limiter: createRateLimiter(1, 500),
    slowDownStatus: [429, 503],
    slowDownMs: 60_000,
    attempts: 6,
    userAgent: `Sonomad/0.1${config.CONTACT_URL ? ` (${config.CONTACT_URL})` : ''}`,
  });
}

export function wikimediaUrl(host: string, parameters: Record<string, string>): URL {
  const url = new URL(`https://${host}/w/api.php`);
  url.search = new URLSearchParams({ ...parameters, format: 'json', formatversion: '2' }).toString();
  return url;
}

export function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}
