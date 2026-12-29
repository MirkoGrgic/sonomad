// @vitest-environment jsdom
import type { Discovery, MapCountry } from '@sonomad/shared';
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createDiscovery, getArtist } from '../../api/discoveries.ts';
import { ApiError } from '../../api/request.ts';
import type { Player } from '../player/createPlayer.ts';
import { useDiscovery } from './useDiscovery.ts';

vi.mock('../../api/discoveries.ts');

const discovery = { artist: { id: 1 }, tracks: [{ id: 5 }] } as Discovery;
const player = {
  getState: () => ({ status: 'waiting' }),
  unlock: vi.fn(),
  load: vi.fn(),
  play: vi.fn(),
  pause: vi.fn(),
  stop: vi.fn(),
} as unknown as Player;

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const start = (reducedMotion = false) =>
  renderHook(() => useDiscovery(player, reducedMotion)).result;
const press = (hook: ReturnType<typeof start>) => act(() => hook.current.discover());

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(createDiscovery).mockResolvedValue(discovery);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

test('travels, opens the sidebar and starts the track 4 seconds after the press', async () => {
  const hook = start();
  await press(hook);
  expect(hook.current.state.phase).toBe('travelling');
  expect(player.load).toHaveBeenCalledWith(discovery.tracks);
  await advance(2399);
  expect(hook.current.state.phase).toBe('travelling');
  await advance(1);
  expect(hook.current.state).toMatchObject({ phase: 'revealed', skipped: false });
  await advance(1599);
  expect(player.play).not.toHaveBeenCalled();
  await advance(1);
  expect(player.play).toHaveBeenCalledExactlyOnceWith(800);
});

test.each([
  ['the Escape key', () => fireEvent.keyDown(window, { key: 'Escape' })],
  ['a click', () => fireEvent.click(document.body)],
])('%s shows the artist and plays at once', async (_name, skip) => {
  const hook = start();
  await press(hook);
  act(() => void skip());
  expect(hook.current.state).toMatchObject({ phase: 'revealed', skipped: true });
  expect(player.play).toHaveBeenCalledExactlyOnceWith();
  await advance(5000);
  expect(player.play).toHaveBeenCalledOnce();
});

test('a new press cancels the journey', async () => {
  const hook = start();
  await press(hook);
  await advance(1000);
  await press(hook);
  await advance(3000);
  expect(player.play).not.toHaveBeenCalled();
  await advance(1000);
  expect(player.play).toHaveBeenCalledOnce();
});

test('closing returns to the start and stops the music', async () => {
  const hook = start();
  await press(hook);
  await advance(3000);
  act(() => hook.current.close());
  expect(hook.current.state).toMatchObject({ phase: 'idle', discovery: null });
  await advance(5000);
  expect(player.play).not.toHaveBeenCalled();
});

test('a failure keeps the previous artist open and says what is wrong', async () => {
  const hook = start();
  await press(hook);
  await advance(5000);
  vi.mocked(createDiscovery).mockRejectedValueOnce(new ApiError('NO_CONNECTION', ''));
  await press(hook);
  expect(hook.current.state).toMatchObject({ phase: 'revealed', discovery });
  expect(hook.current.state.problem?.text).toMatch(/server is not answering/);
  expect(player.pause).toHaveBeenCalled();
  expect(player.stop).not.toHaveBeenCalled();
});

test('with reduced motion the artist is shown at once and music starts after 1 second', async () => {
  const hook = start(true);
  await press(hook);
  await advance(0);
  expect(hook.current.state.phase).toBe('revealed');
  await advance(999);
  expect(player.play).not.toHaveBeenCalled();
  await advance(1);
  expect(player.play).toHaveBeenCalledOnce();
});

test('offers the filters when nothing matches them', async () => {
  const hook = start();
  vi.mocked(createDiscovery).mockRejectedValueOnce(new ApiError('NO_MATCH', 'Nothing matches.'));
  await press(hook);
  expect(hook.current.state).toMatchObject({
    phase: 'idle',
    problem: { text: 'Nothing matches.', offersFilters: true },
  });
});

test('a link opens the artist without sound, also when the journey is skipped', async () => {
  vi.mocked(getArtist).mockResolvedValue(discovery);
  const hook = start();
  await act(() => hook.current.openLink(1));
  await advance(5000);
  expect(hook.current.state.phase).toBe('revealed');
  await act(() => hook.current.openLink(1));
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(hook.current.state.phase).toBe('revealed');
  expect(player.unlock).not.toHaveBeenCalled();
  expect(player.play).not.toHaveBeenCalled();
});

test('the panel of a country covers the artist and does not stop the music', async () => {
  const country = { code: 'JM' } as MapCountry;
  const hook = start();
  await press(hook);
  await advance(3000);
  act(() => hook.current.openCountry(country));
  expect(hook.current.state).toMatchObject({ country, discovery, phase: 'revealed' });
  await advance(1000);
  expect(player.play).toHaveBeenCalledOnce();
  act(() => hook.current.closeCountry());
  expect(hook.current.state).toMatchObject({ country: null, discovery, isDirect: true });
  expect(player.stop).not.toHaveBeenCalled();
});
