import { sleep } from '../lib/sleep.ts';

export interface RateLimiter {
  /** Resolves when the next call may start. */
  wait(): Promise<void>;
  /** Stops all calls for a while, for example after the provider refused one. */
  pause(ms: number): void;
}

/** Allows at most `limit` calls in any period of `periodMs`, in the order of the requests. */
export function createRateLimiter(limit: number, periodMs: number): RateLimiter {
  const starts: number[] = [];
  let pausedUntil = 0;
  let last: Promise<void> = Promise.resolve();

  async function next(): Promise<void> {
    for (;;) {
      const now = Date.now();
      const oldest = starts.length < limit ? undefined : starts[0]!;
      const freeAt = Math.max(pausedUntil, oldest === undefined ? 0 : oldest + periodMs);
      if (freeAt <= now) {
        if (oldest !== undefined) starts.shift();
        starts.push(now);
        return;
      }
      await sleep(freeAt - now);
    }
  }

  return {
    wait() {
      last = last.then(next);
      return last;
    },
    pause(ms) {
      pausedUntil = Math.max(pausedUntil, Date.now() + ms);
    },
  };
}
