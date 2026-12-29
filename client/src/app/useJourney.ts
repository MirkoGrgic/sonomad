import { useMemo } from 'react';
import type { DiscoveryState } from '../features/discovery/discoveryReducer.ts';
import type { Journey } from '../features/globe/GlobeView.tsx';

/** The journey stays the same object while nothing else is opened, so the globe moves only once. */
export function useJourney(state: DiscoveryState): Journey | null {
  const { discovery, pressedAt, country, isDirect } = state;
  return useMemo(() => {
    const target = country ?? discovery?.country;
    return target ? { country: target, pressedAt: isDirect ? null : pressedAt } : null;
  }, [discovery, pressedAt, country, isDirect]);
}
