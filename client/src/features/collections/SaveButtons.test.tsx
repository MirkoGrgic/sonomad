// @vitest-environment jsdom
import type { Collection, User } from '@sonomad/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createCollection, getCollections, setSaved } from '../../api/collections.ts';
import { ApiError } from '../../api/request.ts';
import { createQueryClient } from '../../app/queryClient.ts';
import { SaveButtons } from './SaveButtons.tsx';

vi.mock('../../api/collections.ts');

const ana: User = { id: 1, email: 'a@b.test', displayName: 'Ana', avatarKey: 'oud', role: 'user' };
let stored: Collection[];

function Target() {
  const location = useLocation();
  return <p>{`${location.pathname} ${JSON.stringify(location.state)}`}</p>;
}

function show(user: User | null) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<SaveButtons artist={{ id: 7, name: 'Azra' }} user={user} />} />
          <Route path="*" element={<Target />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const heart = () => screen.getByRole('button', { name: 'Favourite' });
const isPressed = () => heart().getAttribute('aria-pressed');

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  stored = [
    { id: 1, name: 'Favourites', isFavourites: true, artistIds: [], covers: [] },
    { id: 2, name: 'Night drive', isFavourites: false, artistIds: [7], covers: [] },
  ];
  vi.mocked(getCollections).mockImplementation(() =>
    Promise.resolve({ collections: structuredClone(stored) }),
  );
  vi.mocked(setSaved).mockImplementation((id, artistId, isSaved) => {
    const collection = stored.find((item) => item.id === id)!;
    collection.artistIds = isSaved ? [artistId] : [];
    return Promise.resolve([]);
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test('a guest is offered to sign in, and the artist to save goes along', async () => {
  show(null);
  await userEvent.click(heart());
  expect(screen.getByText('/sign-in {"save":{"id":7,"name":"Azra"}}')).toBeTruthy();
  expect(getCollections).not.toHaveBeenCalled();
});

test('the heart saves and removes the artist', async () => {
  show(ana);
  // The list has been read as soon as the menu shows it.
  await userEvent.click(screen.getByRole('button', { name: 'Collections' }));
  await screen.findByRole('checkbox', { name: 'Favourites' });
  expect(isPressed()).toBe('false');
  await userEvent.click(heart());
  await waitFor(() => expect(isPressed()).toBe('true'));
  expect(setSaved).toHaveBeenLastCalledWith(1, 7, true);
  await userEvent.click(heart());
  await waitFor(() => expect(setSaved).toHaveBeenLastCalledWith(1, 7, false));
  await waitFor(() => expect(isPressed()).toBe('false'));
});

test('the heart goes back and explains when saving fails', async () => {
  vi.mocked(setSaved).mockRejectedValue(new ApiError('NO_CONNECTION', 'No answer'));
  show(ana);
  await userEvent.click(screen.getByRole('button', { name: 'Collections' }));
  await screen.findByRole('checkbox', { name: 'Favourites' });
  await userEvent.click(heart());
  expect((await screen.findByRole('alert')).textContent).toMatch(/server is not answering/);
  expect(isPressed()).toBe('false');
});

test('the list shows where the artist is, and a new collection gets it', async () => {
  vi.mocked(createCollection).mockImplementation((name) => {
    stored.push({ id: 3, name, isFavourites: false, artistIds: [], covers: [] });
    return Promise.resolve(3);
  });
  show(ana);
  await userEvent.click(screen.getByRole('button', { name: 'Collections' }));
  const night = await screen.findByRole('checkbox', { name: 'Night drive' });
  expect(night.getAttribute('aria-checked')).toBe('true');
  await userEvent.click(night);
  expect(setSaved).toHaveBeenLastCalledWith(2, 7, false);

  await userEvent.click(screen.getByRole('button', { name: 'New collection' }));
  await userEvent.click(screen.getByRole('button', { name: 'Create' }));
  expect(screen.getByText('Enter a name.')).toBeTruthy();
  await userEvent.type(screen.getByLabelText('Name of the collection'), 'Autumn{Enter}');
  const autumn = await screen.findByRole('checkbox', { name: 'Autumn' });
  await waitFor(() => expect(autumn.getAttribute('aria-checked')).toBe('true'));
  expect(setSaved).toHaveBeenLastCalledWith(3, 7, true);

  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Collections' }));
});
