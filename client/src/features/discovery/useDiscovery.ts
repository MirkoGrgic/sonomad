import type { Discovery, Filters, ListenStart, MapCountry, OpenedVia } from '@sonomad/shared';
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { createDiscovery, createSimilar, getArtist } from '../../api/discoveries.ts';
import { ApiError, messageOf } from '../../api/request.ts';
import type { Player } from '../player/createPlayer.ts';
import { discoveryReducer, initialState, type Problem } from './discoveryReducer.ts';

/** Milliseconds from the press of the button. */
export const REVEAL_AT = 2400;
export const MUSIC_AT = 4000;
export const FADE_MS = 800;
const MUSIC_AT_REDUCED = 1000;
/** The journey starts at most this long after the press. A slower answer moves the whole sequence. */
const MAX_DELAY = 500;

export function useDiscovery(player: Player, reducedMotion: boolean) {
  const [state, dispatch] = useReducer(discoveryReducer, initialState);
  const request = useRef<AbortController>(undefined);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** False for links: a browser does not allow sound before the first click. */
  const withSound = useRef(true);

  const cancel = useCallback(() => {
    request.current?.abort();
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  useEffect(() => cancel, [cancel]);

  const travel = useCallback(
    (discovery: Discovery, via: ListenStart['via'], pressedAt: number) => {
      dispatch({ type: 'found', discovery, via, pressedAt });
      player.load(discovery.tracks);
      const at = (moment: number, work: () => void) =>
        timers.current.push(setTimeout(work, pressedAt + moment - performance.now()));

      at(reducedMotion ? 0 : REVEAL_AT, () => dispatch({ type: 'reveal', skipped: false }));
      if (!withSound.current) return;
      at(reducedMotion ? MUSIC_AT_REDUCED : MUSIC_AT, () => {
        // The user may have used the player in the meantime.
        if (player.getState().status === 'waiting') player.play(FADE_MS);
      });
    },
    [player, reducedMotion],
  );

  /** Returns false if there is nothing to show. */
  const start = useCallback(
    async (
      via: ListenStart['via'],
      load: (signal: AbortSignal) => Promise<Discovery>,
      sound = true,
    ): Promise<boolean> => {
      cancel();
      withSound.current = sound;
      // The previous artist stays open until the answer arrives, so its track must stay too.
      player.pause();
      if (sound) player.unlock();
      const pressedAt = performance.now();
      const current = new AbortController();
      request.current = current;
      dispatch({ type: 'request' });
      try {
        const discovery = await load(current.signal);
        if (current.signal.aborted) return true;
        travel(discovery, via, Math.max(pressedAt, performance.now() - MAX_DELAY));
        return true;
      } catch (error) {
        if (current.signal.aborted) return true;
        dispatch({ type: 'fail', problem: describe(error) });
        return false;
      }
    },
    [cancel, player, travel],
  );

  const actions = useMemo(
    () => ({
      discover: (filters: Filters = {}) =>
        start('random', (signal) => createDiscovery(filters, signal)),
      findSimilar: (artistId: number) =>
        start('similar', (signal) => createSimilar(artistId, signal)),
      openArtist: (id: number, via: OpenedVia) =>
        start(via, (signal) => getArtist(id, via, signal)),
      openLink: (id: number) =>
        start('link', (signal) => getArtist(id, 'link', signal), false),
      /** The music keeps playing, and starts if it was about to. */
      openCountry: (country: MapCountry) => {
        request.current?.abort();
        dispatch({ type: 'openCountry', country });
      },
      closeCountry: () => dispatch({ type: 'closeCountry' }),
    }),
    [start],
  );

  const skip = useCallback(() => {
    cancel();
    dispatch({ type: 'reveal', skipped: true });
    if (withSound.current) player.play();
  }, [cancel, player]);

  const close = useCallback(() => {
    cancel();
    player.stop();
    dispatch({ type: 'close' });
  }, [cancel, player]);

  // A click anywhere or the Escape key skips the journey.
  const travelling = state.phase === 'travelling';
  useEffect(() => {
    if (!travelling) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') skip();
    };
    const onClick = (event: MouseEvent) => {
      // Buttons do their own work, for example start another journey.
      if (!(event.target instanceof Element && event.target.closest('button, a, input'))) skip();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', onClick);
    };
  }, [travelling, skip]);

  return useMemo(() => ({ state, close, ...actions }), [state, close, actions]);
}

function describe(error: unknown): Problem {
  const code = error instanceof ApiError ? error.code : undefined;
  // The address of a link can be written by hand.
  const text = code === 'VALIDATION_ERROR' ? 'This artist is not available.' : messageOf(error);
  return { text, offersFilters: code === 'NO_MATCH' };
}
