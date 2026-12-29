// @vitest-environment jsdom
import type { Badge } from '@sonomad/shared';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createQueryClient } from '../../app/queryClient.ts';
import { BadgeNotice } from './BadgeNotice.tsx';
import { announceBadges, describeSuccess } from './newBadges.ts';

const badge = (id: number, change: Partial<Badge> = {}): Badge => ({
  id,
  title: `Badge ${id}`,
  description: '5 countries',
  artworkKey: 'footprint',
  metal: 'silver',
  ruleType: 'countries_visited',
  ...change,
});

let client: QueryClient;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const announce = (...badges: Badge[]) =>
  act(async () => {
    announceBadges(client, badges);
    await vi.advanceTimersByTimeAsync(0);
  });

beforeEach(() => {
  vi.useFakeTimers();
  client = createQueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <BadgeNotice reducedMotion={false} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('several badges are shown one after another and disappear', async () => {
  await announce(badge(1), badge(2));
  expect(screen.getByRole('status').textContent).toContain('You have heard 5 countries.');
  expect(screen.getByText('Badge 1')).toBeTruthy();
  expect(screen.queryByText('Badge 2')).toBeNull();
  await wait(8000);
  await wait(500);
  expect(screen.queryByText('Badge 1')).toBeNull();
  expect(screen.getByText('Badge 2')).toBeTruthy();
  await wait(8000);
  await wait(500);
  expect(screen.getByRole('status').textContent).toBe('');
});

test('the notice stays while the pointer or the focus is on it', async () => {
  await announce(badge(1));
  const notice = screen.getByRole('status').firstElementChild!;
  await wait(5000);
  fireEvent.pointerEnter(notice);
  await wait(60_000);
  fireEvent.focus(screen.getByRole('link'));
  fireEvent.pointerLeave(notice);
  await wait(60_000);
  expect(screen.getByText('Badge 1')).toBeTruthy();
  fireEvent.blur(screen.getByRole('link'));
  await wait(8000);
  await wait(500);
  expect(screen.queryByText('Badge 1')).toBeNull();
});

test('the link removes all notices', async () => {
  await announce(badge(1), badge(2));
  fireEvent.click(screen.getByRole('link', { name: 'Show badges' }));
  await wait(0);
  expect(screen.getByRole('status').textContent).toBe('');
});

test.each<[Badge['ruleType'], string, string]>([
  ['genre_countries', 'One main genre from 5 countries', 'You have heard one main genre from 5 countries.'],
  ['small_scene', 'The only artist of a country', 'You have heard the only artist of a country.'],
  ['listens_total', '10 listens', 'You have completed 10 listens.'],
  ['region_countries', 'Balkan music.', 'You have heard Balkan music.'],
  [
    'collection_countries',
    'A collection with artists from 10 countries',
    'You have made a collection with artists from 10 countries.',
  ],
])('%s is told in a sentence', (ruleType, description, sentence) => {
  expect(describeSuccess(badge(1, { ruleType, description }))).toBe(sentence);
});
