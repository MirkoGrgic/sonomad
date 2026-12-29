// @vitest-environment jsdom
import type { MyBadge, Stamp, User } from '@sonomad/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { clearHistory, getMyBadges, getPassport } from '../../api/account.ts';
import { getCollections } from '../../api/collections.ts';
import { createQueryClient } from '../../app/queryClient.ts';
import { ProfilePage } from './ProfilePage.tsx';

vi.mock('../../api/account.ts');
vi.mock('../../api/collections.ts');

const user: User = {
  id: 1,
  email: 'ana@example.test',
  displayName: 'Ana',
  avatarKey: 'oud',
  role: 'user',
};
const stamps = (count: number): Stamp[] =>
  Array.from({ length: count }, (_, index) => ({
    code: `${String.fromCharCode(65 + Math.floor(index / 26))}${String.fromCharCode(65 + (index % 26))}`,
    name: `Country ${index + 1}`,
    region: { slug: 'balkans', color: '#E8607C' },
    visitedAt: '2026-12-26T12:00:00.000Z',
  }));
const badge = (id: number, change: Partial<MyBadge>): MyBadge => ({
  id,
  title: `Badge ${id}`,
  description: '5 countries',
  artworkKey: 'footprint',
  metal: 'silver',
  ruleType: 'countries_visited',
  progress: 2,
  needed: 5,
  earnedAt: null,
  ...change,
});

function show(address: string) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[address]}>
        <ProfilePage user={user} left={0} onClose={vi.fn()} onOpenArtist={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(getPassport).mockResolvedValue({
    stamps: stamps(14),
    regions: [{ slug: 'balkans', name: 'Balkans', color: '#E8607C', visited: 4, total: 10 }],
    genres: ['Rock', 'Folk'],
  });
  vi.mocked(getMyBadges).mockResolvedValue({
    badges: [
      badge(1, { progress: 5, earnedAt: '2026-12-26T12:00:00.000Z' }),
      badge(2, { ruleType: 'long_haul', progress: 9310, needed: 18_000 }),
    ],
  });
  vi.mocked(getCollections).mockResolvedValue({ collections: [] });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test('the passport opens at the newest stamps and its pages can be turned', async () => {
  show('/profile');
  expect(await screen.findByRole('img', { name: 'Country 14, 26 Dec 2026' })).toBeTruthy();
  expect(screen.getByText('Pages 3 and 4 of 4')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Next pages' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Previous pages' }));
  expect(screen.getByText('Pages 1 and 2 of 4')).toBeTruthy();
  expect(within(screen.getByRole('region', { name: 'Stamps' })).getAllByRole('img')).toHaveLength(12);
  expect(screen.getByText('4 of 10')).toBeTruthy();
  expect(screen.getByText('Rock, Folk')).toBeTruthy();
});

test('an empty passport says how to get a stamp', async () => {
  vi.mocked(getPassport).mockResolvedValue({ stamps: [], regions: [], genres: [] });
  show('/profile');
  expect(await screen.findByText(/Listen to an artist for 10 seconds/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /pages/ })).toBeNull();
});

test('badges are grouped and show either the date or the progress', async () => {
  show('/profile');
  await userEvent.click(screen.getByRole('link', { name: 'Badges' }));
  expect(await screen.findByText('1 of 2 earned')).toBeTruthy();
  const group = (name: string) => within(screen.getByRole('region', { name }));
  expect(group('Countries').getByText('Silver, 26 Dec 2026')).toBeTruthy();
  expect(group('Special').getByText('9,310 of 18,000')).toBeTruthy();
  expect(screen.queryByRole('region', { name: 'Genres' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Badges' }).getAttribute('aria-current')).toBe('page');
});

test('the history is cleared only after a confirmation', async () => {
  vi.mocked(clearHistory).mockResolvedValue(undefined);
  show('/profile');
  await userEvent.click(screen.getByRole('button', { name: 'Clear discovery history' }));
  expect(clearHistory).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Clear history' }));
  await waitFor(() => expect(clearHistory).toHaveBeenCalledOnce());
  expect(await screen.findByText('Your discovery history has been cleared.')).toBeTruthy();
});
