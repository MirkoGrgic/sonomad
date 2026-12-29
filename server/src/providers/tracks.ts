import { normaliseName } from '../lib/normaliseName.ts';
import { MAX_TRACKS, type ProviderTrack } from './AudioProvider.ts';

/** Removes repeated titles, for example the same song on an album and on a compilation. */
export function selectTracks(tracks: ProviderTrack[]): ProviderTrack[] {
  const titles = new Set<string>();
  const selected: ProviderTrack[] = [];
  for (const track of tracks) {
    const title = normaliseName(track.title);
    if (titles.has(title)) continue;
    titles.add(title);
    selected.push(track);
    if (selected.length === MAX_TRACKS) break;
  }
  return selected;
}
