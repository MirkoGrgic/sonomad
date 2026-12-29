import type { Track } from '@sonomad/shared';
import { beforeEach, expect, test, vi } from 'vitest';
import { type AudioElement, createPlayer } from './createPlayer.ts';

/** An audio element whose URLs work unless they contain "bad". */
class FakeAudio implements AudioElement {
  volume = 1;
  currentTime = 0;
  duration = 30;
  blocked = false;
  #src = '';
  #listeners = new Map<string, () => void>();

  get src() {
    return this.#src;
  }
  set src(url: string) {
    this.#src = url;
    this.currentTime = 0;
    queueMicrotask(() => this.emit(url.includes('bad') ? 'error' : 'loadedmetadata'));
  }
  addEventListener(event: string, listener: unknown) {
    this.#listeners.set(event, listener as () => void);
  }
  emit(event: string) {
    this.#listeners.get(event)?.();
  }
  play() {
    if (this.blocked) return Promise.reject(new DOMException('Blocked', 'NotAllowedError'));
    if (!this.#src.includes('bad')) queueMicrotask(() => this.emit('playing'));
    return Promise.resolve();
  }
  pause() {
    this.emit('pause');
  }
}

const track = (id: number, previewUrl: string | null = null): Track => ({
  id,
  title: `Track ${id}`,
  provider: previewUrl ? 'itunes' : 'deezer',
  coverUrl: null,
  storeUrl: null,
  previewUrl,
});
const settle = () => vi.advanceTimersByTimeAsync(0);

let audio: FakeAudio;
const refresh = vi.fn<(id: number) => Promise<string>>();
const create = () => createPlayer(audio, refresh);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
  audio = new FakeAudio();
  refresh.mockReset().mockImplementation((id) => Promise.resolve(`fresh-${id}`));
  return () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  };
});

test('prepares a track, waits, and fades in', async () => {
  const player = create();
  player.load([track(1), track(2)]);
  await settle();
  expect(audio.src).toBe('fresh-1');
  expect(player.getState()).toMatchObject({ status: 'waiting', duration: 30 });

  player.play(800);
  expect(audio.volume).toBe(0);
  await vi.advanceTimersByTimeAsync(440);
  expect(audio.volume).toBeGreaterThan(0.3);
  expect(audio.volume).toBeLessThan(0.7);
  await vi.advanceTimersByTimeAsync(800);
  expect(audio.volume).toBe(1);
  expect(player.getState().status).toBe('playing');
});

test('plays as soon as a slow URL arrives', async () => {
  refresh.mockImplementation(
    () => new Promise((resolve) => setTimeout(() => resolve('late'), 3000)),
  );
  const player = create();
  player.load([track(1)]);
  player.play();
  expect(player.getState().status).toBe('waiting');
  await vi.advanceTimersByTimeAsync(3000);
  expect(player.getState().status).toBe('playing');
});

test('stops at the end and does not continue with the next track', async () => {
  const player = create();
  player.load([track(1), track(2)]);
  player.play();
  await settle();
  audio.emit('ended');
  await settle();
  expect(player.getState()).toMatchObject({ status: 'ended', track: { id: 1 }, position: 30 });
});

test('refreshes a failed URL once, then tries the next track', async () => {
  refresh.mockImplementation((id) => Promise.resolve(id === 1 ? 'bad' : `fresh-${id}`));
  const player = create();
  player.load([track(1, 'bad-stored'), track(2)]);
  player.play();
  await settle();
  expect(refresh.mock.calls).toEqual([[1], [2]]);
  expect(player.getState()).toMatchObject({ status: 'playing', track: { id: 2 } });
});

test('gives up after three tracks and keeps the first one on the screen', async () => {
  refresh.mockRejectedValue(new Error('no preview'));
  const player = create();
  player.load([1, 2, 3, 4].map((id) => track(id)));
  player.play();
  await settle();
  expect(refresh.mock.calls).toEqual([[1], [2], [3]]);
  expect(player.getState()).toMatchObject({ status: 'unavailable', track: { id: 1 } });
});

test('an old Deezer URL is replaced before playing on from the same place', async () => {
  const player = create();
  player.load([track(1)]);
  player.play();
  await settle();
  audio.currentTime = 12;
  audio.emit('timeupdate');
  player.toggle();
  expect(player.getState().status).toBe('paused');

  await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
  refresh.mockResolvedValue('fresh-again');
  player.toggle();
  await settle();
  expect(audio.src).toBe('fresh-again');
  expect(audio.currentTime).toBe(12);
  expect(player.getState().status).toBe('playing');
});

test('shows the play button when the browser blocks the sound', async () => {
  audio.blocked = true;
  const player = create();
  player.load([track(1)]);
  player.play();
  await settle();
  expect(player.getState().status).toBe('paused');
});

test('pausing keeps the track, also while its URL is loading', async () => {
  const player = create();
  player.load([track(1)]);
  player.play();
  player.pause();
  await settle();
  expect(player.getState()).toMatchObject({ status: 'waiting', track: { id: 1 } });
  player.toggle();
  await settle();
  player.pause();
  expect(player.getState()).toMatchObject({ status: 'paused', track: { id: 1 } });
});

test('ignores the answer for a track that is no longer chosen', async () => {
  const answers = new Map<number, (url: string) => void>();
  refresh.mockImplementation((id) => new Promise((resolve) => answers.set(id, resolve)));
  const player = create();
  player.load([track(1), track(2)]);
  player.playTrack(track(2));
  answers.get(2)!('second');
  await settle();
  answers.get(1)!('first');
  await settle();
  expect(audio.src).toBe('second');

  player.stop();
  expect(player.getState()).toMatchObject({ status: 'empty', track: null });
});
