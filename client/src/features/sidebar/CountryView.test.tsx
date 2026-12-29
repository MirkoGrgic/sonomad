// @vitest-environment jsdom
import type { MapCountry } from '@sonomad/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { getCountry, getCountryArtists } from '../../api/countries.ts';
import type { Player } from '../player/createPlayer.ts';
import { CountryView } from './CountryView.tsx';

vi.mock('../../api/countries.ts');

const jamaica: MapCountry = {
  code: 'JM',
  numericCode: '388',
  name: 'Jamaica',
  latitude: 18,
  longitude: -77,
  region: { slug: 'x', name: 'Latin America & Caribbean', color: '#F08D58' },
  artistCount: 21,
};
const empty = { track: null, status: 'empty', position: 0, duration: 0, volume: 1 };
const player = { subscribe: () => () => {}, getState: () => empty } as unknown as Player;
const handlers = { onBack: vi.fn(), onDiscover: vi.fn(), onOpenArtist: vi.fn() };

function show(country: MapCountry, artist: { id: number; name: string } | null = null) {
  vi.mocked(getCountry).mockResolvedValue({
    code: 'JM',
    description: { text: 'Mento and ska.', source: 'wikipedia', url: 'https://example.test' },
    genres: [
      { slug: 'reggae', name: 'Reggae and dub', count: 20 },
      { slug: 'pop', name: 'Pop', count: 3 },
    ],
  });
  vi.mocked(getCountryArtists).mockImplementation((_code, page) =>
    Promise.resolve({ artists: [{ id: page, name: `Artist ${page}` }], page, pageCount: 2 }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CountryView country={country} artist={artist} player={player} {...handlers} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test('shows the scene, discovers from it and opens its artists', async () => {
  const user = userEvent.setup();
  show(jamaica, { id: 9, name: 'Eric Donaldson' });
  expect(await screen.findByText('Reggae and dub 20, Pop 3')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Wikipedia, CC BY-SA 4.0' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Discover from Jamaica' }));
  expect(handlers.onDiscover).toHaveBeenCalledOnce();
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(await screen.findByRole('button', { name: 'Artist 2' }));
  expect(handlers.onOpenArtist).toHaveBeenCalledWith(2);
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Back to Eric Donaldson' }));
  expect(handlers.onBack).toHaveBeenCalledOnce();
});

test('a country without artists offers nothing to discover', () => {
  show({ ...jamaica, artistCount: 0 });
  expect(screen.getByText('No artists from this country yet.')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});
