import type { Badge, ListenCompleted, Track } from '@sonomad/shared';
import { beforeEach, expect, test, vi } from 'vitest';
import { completeListen, startListen } from '../../api/listens.ts';
import type { Player, PlayerState } from './createPlayer.ts';
import { LISTEN_MS, recordListens } from './recordListens.ts';

vi.mock('../../api/listens.ts');

const track = (id: number) => ({ id }) as Track;
const result: ListenCompleted = { newStamp: 'HR', badges: [] as Badge[] };

let state: Pick<PlayerState, 'track' | 'status'>;
let listener: (() => void) | undefined;
const player = {
  getState: () => state,
  subscribe: (next: () => void) => {
    listener = next;
    return () => (listener = undefined);
  },
} as unknown as Player;
const onComplete = vi.fn();
const record = () => recordListens(player, { via: () => 'random', onComplete });
/** Changes the player and lets the answers of the server arrive. */
async function set(status: PlayerState['status'], id = 1) {
  state = { track: track(id), status };
  listener?.();
  await vi.advanceTimersByTimeAsync(0);
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  listener = undefined;
  onComplete.mockReset();
  state = { track: null, status: 'empty' };
  let id = 100;
  vi.mocked(startListen).mockReset().mockImplementation(() => Promise.resolve((id += 1)));
  vi.mocked(completeListen).mockReset().mockResolvedValue(result);
  return () => {
    vi.useRealTimers();
  };
});

test('a track is recorded once after 10 seconds of playing', async () => {
  record();
  await set('waiting');
  await wait(20_000);
  expect(startListen).not.toHaveBeenCalled();
  await set('playing');
  expect(startListen).toHaveBeenCalledExactlyOnceWith({ trackId: 1, via: 'random' });
  await wait(LISTEN_MS - 100);
  expect(completeListen).not.toHaveBeenCalled();
  await wait(100);
  expect(completeListen).toHaveBeenCalledExactlyOnceWith(101);
  expect(onComplete).toHaveBeenCalledExactlyOnceWith(result);
  await set('playing');
  await wait(60_000);
  expect(completeListen).toHaveBeenCalledOnce();
});

test('a pause does not count, and it does not start a new listen', async () => {
  record();
  await set('playing');
  await wait(6000);
  await set('paused');
  await wait(60_000);
  expect(completeListen).not.toHaveBeenCalled();
  await set('playing');
  await wait(LISTEN_MS - 6000);
  expect(completeListen).toHaveBeenCalledOnce();
  expect(startListen).toHaveBeenCalledOnce();
});

test('another track and the same track after its end are new listens', async () => {
  record();
  await set('playing', 1);
  await wait(9000);
  await set('waiting', 2);
  await set('playing', 2);
  await wait(9000);
  expect(completeListen).not.toHaveBeenCalled();
  await wait(LISTEN_MS);
  expect(completeListen).toHaveBeenCalledExactlyOnceWith(102);
  await set('ended', 2);
  await set('playing', 2);
  expect(startListen).toHaveBeenCalledTimes(3);
});

test('a late answer for another track is ignored', async () => {
  let answer: (id: number) => void = () => {};
  vi.mocked(startListen).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  record();
  await set('playing', 1);
  await set('playing', 2);
  answer(500);
  await wait(LISTEN_MS);
  expect(completeListen).toHaveBeenCalledExactlyOnceWith(101);
});

test('a user who signs in during a track gets it recorded, and signing out stops it', async () => {
  await set('playing');
  const stop = record();
  await wait(0);
  expect(startListen).toHaveBeenCalledOnce();
  stop();
  await wait(LISTEN_MS);
  expect(completeListen).not.toHaveBeenCalled();
});

test('a failure of the server is silent', async () => {
  vi.mocked(completeListen).mockRejectedValue(new Error('no'));
  record();
  await set('playing');
  await wait(LISTEN_MS);
  expect(onComplete).not.toHaveBeenCalled();
});
