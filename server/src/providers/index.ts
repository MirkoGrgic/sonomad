import type { Config } from '../config.ts';
import type { AudioProvider, ProviderName } from './AudioProvider.ts';
import { createDeezer } from './deezer.ts';
import { createItunes } from './itunes.ts';
import { createRateLimiter } from './rateLimiter.ts';

/** Creates the active providers in their order. Each has one limiter for the whole process. */
export function createProviders(
  config: Config,
  { attempts }: { attempts: number },
): AudioProvider[] {
  const create: Record<ProviderName, () => AudioProvider> = {
    deezer: () =>
      createDeezer({
        limiter: createRateLimiter(config.DEEZER_CALLS_PER_5_SECONDS, 5000),
        attempts,
      }),
    itunes: () =>
      createItunes({
        limiter: createRateLimiter(config.ITUNES_CALLS_PER_MINUTE, 60_000),
        attempts,
        country: config.ITUNES_COUNTRY,
      }),
  };
  return config.AUDIO_PROVIDERS.map((name) => create[name]());
}
