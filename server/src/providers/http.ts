import { sleep } from '../lib/sleep.ts';
import type { RateLimiter } from './rateLimiter.ts';

export class ProviderError extends Error {
  override name = 'ProviderError';
}

/** Thrown by `check` when the service asks for fewer calls in a normal response. */
export class TooManyRequests extends Error {
  override name = 'TooManyRequests';
  /** How long the service asked to wait, if it said so. */
  readonly waitMs: number | undefined;
  constructor(message: string, waitMs?: number) {
    super(message);
    this.waitMs = waitMs;
  }
}

export interface JsonClientOptions {
  name: string;
  limiter: RateLimiter;
  /** Status codes that mean "slow down". */
  slowDownStatus: number[];
  /** Wait after such a status when the service does not say how long. */
  slowDownMs: number;
  /** Number of attempts. A user is not kept waiting, so the server uses fewer than the import. */
  attempts: number;
  userAgent?: string;
  fetch?: typeof fetch;
  /** Looks for errors in the body of a successful response. */
  check?: (body: unknown) => void;
}

export type JsonClient = (url: URL) => Promise<unknown>;

/** A client that respects the limiter and repeats failed calls. */
export function createJsonClient(options: JsonClientOptions): JsonClient {
  const { name, limiter, attempts } = options;
  const send = options.fetch ?? fetch;

  async function attempt(url: URL): Promise<unknown> {
    await limiter.wait();
    const response = await send(url, {
      headers: options.userAgent ? { 'User-Agent': options.userAgent } : {},
      signal: AbortSignal.timeout(20_000),
    });
    if (options.slowDownStatus.includes(response.status)) {
      const seconds = Number(response.headers.get('Retry-After'));
      throw new TooManyRequests(
        `${name} asked for fewer calls`,
        seconds > 0 ? seconds * 1000 : undefined,
      );
    }
    if (!response.ok) {
      const message = `${name} answered with status ${response.status}`;
      const error =
        response.status === 403 ? new RequestDenied(message) : new ProviderError(message);
      // Repeating does not help when the request itself is wrong.
      if (response.status < 500) throw new PermanentError(error);
      throw error;
    }
    const body: unknown = await response.json();
    options.check?.(body);
    return body;
  }

  return async (url) => {
    for (let count = 1; ; count += 1) {
      try {
        return await attempt(url);
      } catch (error) {
        if (error instanceof PermanentError) throw error.reason;
        if (error instanceof TooManyRequests) limiter.pause(error.waitMs ?? options.slowDownMs);
        if (count >= attempts) {
          throw error instanceof ProviderError
            ? error
            : new ProviderError(`${name} did not answer`, { cause: error });
        }
        await sleep(500 * 2 ** count);
      }
    }
  };
}

/** The service refused the request itself, for example because of its text. */
export class RequestDenied extends ProviderError {
  override name = 'RequestDenied';
}

class PermanentError extends Error {
  readonly reason: ProviderError;
  constructor(reason: ProviderError) {
    super(reason.message);
    this.reason = reason;
  }
}
