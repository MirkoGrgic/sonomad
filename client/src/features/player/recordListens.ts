import type { ListenCompleted, ListenStart } from '@sonomad/shared';
import { completeListen, startListen } from '../../api/listens.ts';
import type { Player } from './createPlayer.ts';

/** A little more than the server needs, because clocks are not exact. */
export const LISTEN_MS = 10_100;

interface RecordOptions {
  /** How the visitor came to the artist whose track plays. */
  via: () => ListenStart['via'];
  onComplete: (result: ListenCompleted) => void;
}

/**
 * Records every track that a signed-in user hears for 10 seconds. Only the time in which it really
 * plays counts, from the moment when the server knows about it. Returns a function that stops.
 */
export function recordListens(player: Player, { via, onComplete }: RecordOptions): () => void {
  /** The track that counts now. Undefined before it starts and after it ends. */
  let trackId: number | undefined;
  let listenId: number | undefined;
  let heard = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let countedFrom: number | undefined;
  /** Changes with every track, so that late answers are ignored. */
  let run = 0;

  function pause() {
    if (countedFrom === undefined) return;
    clearTimeout(timer);
    heard += Date.now() - countedFrom;
    countedFrom = undefined;
  }

  function count() {
    if (listenId === undefined || countedFrom !== undefined) return;
    const id = listenId;
    countedFrom = Date.now();
    timer = setTimeout(() => {
      listenId = undefined;
      countedFrom = undefined;
      // A failure must not disturb the music. The next listen has its own chance.
      completeListen(id).then(onComplete, () => undefined);
    }, LISTEN_MS - heard);
  }

  function forget() {
    pause();
    run += 1;
    trackId = undefined;
    listenId = undefined;
    heard = 0;
  }

  function follow() {
    const { track, status } = player.getState();
    if (trackId !== undefined && track?.id !== trackId) forget();
    if (status !== 'playing' || !track) {
      pause();
      // Playing a track again is a new listen.
      if (status === 'ended') forget();
      return;
    }
    if (trackId !== undefined) {
      count();
      return;
    }
    trackId = track.id;
    const current = run;
    startListen({ trackId: track.id, via: via() }).then(
      (id) => {
        if (current !== run) return;
        listenId = id;
        if (player.getState().status === 'playing') count();
      },
      () => undefined,
    );
  }

  const unsubscribe = player.subscribe(follow);
  follow();
  return () => {
    unsubscribe();
    forget();
  };
}
