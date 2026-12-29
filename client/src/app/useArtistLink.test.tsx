// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { useArtistLink } from './useArtistLink.ts';

const open = vi.fn<(id: number) => Promise<boolean>>();
const close = vi.fn();

function start(path: string) {
  const { result, rerender } = renderHook(
    ({ shown }: { shown: number | null }) => {
      const path = useLocation().pathname;
      useArtistLink({ shown, isCovered: path === '/profile', open, close });
      return { path, navigate: useNavigate() };
    },
    {
      initialProps: { shown: null as number | null },
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
      ),
    },
  );
  return { result, show: (shown: number | null) => rerender({ shown }) };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test('a link opens its artist, and the address stays', async () => {
  open.mockResolvedValue(true);
  const { result, show } = start('/artist/5');
  await act(async () => {});
  expect(open).toHaveBeenCalledExactlyOnceWith(5);
  show(5);
  expect(result.current.path).toBe('/artist/5');
  expect(open).toHaveBeenCalledOnce();
});

test('the address follows the open artist', () => {
  const { result, show } = start('/');
  show(7);
  expect(result.current.path).toBe('/artist/7');
  show(8);
  expect(result.current.path).toBe('/artist/8');
  show(null);
  expect(result.current.path).toBe('/');
  expect(open).not.toHaveBeenCalled();
});

test('"back" opens the previous artist, and closes the sidebar at the start', async () => {
  open.mockResolvedValue(true);
  const { result, show } = start('/');
  show(7);
  show(8);
  await act(() => Promise.resolve(result.current.navigate(-1)));
  expect(open).toHaveBeenCalledExactlyOnceWith(7);
  show(7);
  await act(() => Promise.resolve(result.current.navigate(-1)));
  expect(close).toHaveBeenCalledOnce();
});

test('the address of an artist that is not available is left', async () => {
  open.mockResolvedValue(false);
  const { result } = start('/artist/99');
  await act(async () => {});
  expect(result.current.path).toBe('/');
});

test('the artist stays open below the profile', async () => {
  const { result, show } = start('/');
  show(7);
  await act(() => Promise.resolve(result.current.navigate('/profile')));
  await act(() => Promise.resolve(result.current.navigate('/artist/7')));
  expect(open).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  await act(() => Promise.resolve(result.current.navigate('/profile')));
  // A new artist leaves the profile, and the address of the start view closes the artist.
  show(8);
  expect(result.current.path).toBe('/artist/8');
  await act(() => Promise.resolve(result.current.navigate('/profile')));
  await act(() => Promise.resolve(result.current.navigate('/')));
  expect(close).toHaveBeenCalledOnce();
});
