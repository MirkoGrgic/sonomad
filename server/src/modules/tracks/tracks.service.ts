import type { Queryable } from '../../db/pool.ts';
import { AppError } from '../../errors.ts';
import type { AudioProvider } from '../../providers/AudioProvider.ts';
import { findPublishedTrack, savePreviewUrl } from './tracks.repository.ts';

/** A busy limiter must not keep the listener waiting. */
const MAX_WAIT_MS = 4000;

export async function refreshPreview(
  db: Queryable,
  providers: AudioProvider[],
  id: number,
  maxWaitMs = MAX_WAIT_MS,
): Promise<string> {
  const track = await findPublishedTrack(db, id);
  const provider = providers.find((item) => item.name === track?.provider);
  if (!track || !provider) throw new AppError(404, 'NOT_FOUND', 'This track is not available.');

  let url: string | null;
  try {
    url = await withTimeout(provider.refreshPreview(track.externalId), maxWaitMs);
  } catch (error) {
    throw new AppError(502, 'PROVIDER_ERROR', 'The preview could not be loaded.', undefined, error);
  }
  if (!url) throw new AppError(404, 'NOT_FOUND', 'This track has no preview any more.');
  if (track.provider === 'itunes') await savePreviewUrl(db, id, url);
  return url;
}

async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The audio provider took too long')), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
