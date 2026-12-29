// @vitest-environment jsdom
import type { AdminArtist, AdminChallenge, User } from '@sonomad/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getCurrentUser } from '../../api/account.ts';
import * as api from '../../api/admin.ts';
import { ApiError } from '../../api/request.ts';
import { createQueryClient } from '../../app/queryClient.ts';
import AdminApp from './AdminApp.tsx';
import { fromPlayerId, toPlayerTrack } from './playerIds.ts';

vi.mock('../../api/account.ts');
vi.mock('../../api/admin.ts');

const admin: User = {
  id: 1,
  email: 'ana@example.test',
  displayName: 'Ana',
  avatarKey: 'oud',
  role: 'admin',
};
const artist: AdminArtist = {
  id: 7,
  name: 'Termiti',
  type: 'band',
  country: null,
  city: null,
  genres: [
    { id: 1, name: 'Rock' },
    { id: 2, name: 'punk' },
  ],
  description: null,
  pictureUrl: null,
  status: 'review',
  isOriginUnclear: true,
  profile: null,
  tracks: [],
  evidence: [
    { source: 'musicbrainz', city: 'Rijeka', country: { code: 'HR', name: 'Croatia' } },
    { source: 'wikidata', city: null, country: { code: 'HR', name: 'Croatia' } },
  ],
};
const balkans = { id: 1, name: 'Balkans', color: '#E8607C' };
const country = (code: string, name: string) => ({
  code,
  name,
  region: balkans,
  extraRegions: [],
  artistCount: 0,
});

function show(address: string) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal(
    'Audio',
    vi.fn(function Audio() {
      return { addEventListener: vi.fn(), pause: vi.fn(), play: () => Promise.resolve() };
    }),
  );
  vi.mocked(getCurrentUser).mockResolvedValue({ user: admin });
  vi.mocked(api.getReviewCounts).mockResolvedValue({ former: 2000, differs: 1, audio: 0 });
  vi.mocked(api.getCountries).mockResolvedValue({
    countries: [country('HR', 'Croatia'), country('RS', 'Serbia')],
  });
  vi.mocked(api.getArtist).mockResolvedValue(artist);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

test('ordinary users and guests see no part of the administration', async () => {
  vi.mocked(getCurrentUser).mockResolvedValue({ user: { ...admin, role: 'user' } });
  show('/admin/users');
  expect(await screen.findByText(/Only administrators can open this page/)).toBeTruthy();
  cleanup();
  vi.mocked(getCurrentUser).mockResolvedValue({ user: null });
  show('/admin');
  expect(await screen.findByRole('link', { name: 'Sign in' })).toBeTruthy();
  expect(screen.queryByRole('navigation')).toBeNull();
  expect(api.getArtists).not.toHaveBeenCalled();
});

test('the list of artists follows its filters and returns to the first page', async () => {
  const { id, name, pictureUrl, status } = artist;
  vi.mocked(api.getArtists).mockResolvedValue({
    artists: [{ id, name, pictureUrl, status, country: null, genre: 'Rock' }],
    total: 120,
    pageCount: 3,
  });
  show('/admin');
  const row = await screen.findByRole('row', { name: /Termiti/ });
  expect(within(row).getByText('Not decided')).toBeTruthy();
  expect(within(row).getByText('In review')).toBeTruthy();
  expect(screen.getByRole('link', { name: /Review/ }).textContent).toContain('2,001');

  const lastQuery = () => vi.mocked(api.getArtists).mock.lastCall?.[0];
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(lastQuery()).toMatchObject({ page: 2 }));
  await userEvent.type(screen.getByLabelText('Search by name'), 'term');
  await waitFor(() => expect(lastQuery()).toMatchObject({ q: 'term', page: 1 }));
  await userEvent.selectOptions(screen.getByLabelText('Status'), 'Hidden');
  await waitFor(() => expect(lastQuery()).toMatchObject({ q: 'term', status: 'hidden' }));
});

test('the review brings the next artist after a decision and after "Skip"', async () => {
  const second = { ...artist, id: 8, name: 'Paraf' };
  vi.mocked(api.getReviewItem).mockImplementation((_kind, skipped) =>
    Promise.resolve({
      artist: vi.mocked(api.resolveOrigin).mock.calls.length
        ? null
        : skipped.includes(7)
          ? second
          : artist,
    }),
  );
  vi.mocked(api.resolveOrigin).mockResolvedValue({
    ...second,
    isOriginUnclear: false,
    country: { code: 'HR', name: 'Croatia', region: balkans },
  });
  show('/admin/review');
  expect(await screen.findByRole('heading', { name: 'Termiti' })).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
  expect(await screen.findByRole('heading', { name: 'Paraf' })).toBeTruthy();

  const select = screen.getByLabelText<HTMLSelectElement>('Country');
  await waitFor(() => expect(select.value).toBe('HR'));
  await userEvent.selectOptions(select, '');
  await userEvent.click(screen.getByRole('button', { name: 'Confirm country' }));
  expect(screen.getByText('Choose a country.')).toBeTruthy();
  expect(document.activeElement).toBe(select);
  await userEvent.selectOptions(select, 'HR');
  await userEvent.click(screen.getByRole('button', { name: 'Confirm country' }));
  expect(await screen.findByText(/Paraf belongs to Croatia\. The next import looks/)).toBeTruthy();
  expect(api.resolveOrigin).toHaveBeenCalledWith(8, 'HR');
  expect(screen.getByText(/Only the artists that you skipped are left/)).toBeTruthy();
});

test('a wrong profile is replaced after listening to the right one', async () => {
  const track = {
    externalId: '55',
    provider: 'deezer' as const,
    title: 'Vjeran pas',
    coverUrl: null,
    storeUrl: null,
    previewUrl: null,
  };
  vi.mocked(api.searchProfiles).mockResolvedValue({
    profiles: [
      {
        provider: 'deezer',
        externalId: '9',
        name: 'Termiti',
        url: null,
        pictureUrl: null,
        usedBy: null,
      },
      {
        provider: 'itunes',
        externalId: '9',
        name: 'The Termites',
        url: null,
        pictureUrl: null,
        usedBy: { id: 3, name: 'Termites' },
      },
    ],
    failed: [],
  });
  vi.mocked(api.getProfileTracks).mockResolvedValue({ tracks: [track] });
  vi.mocked(api.getAudioPreview).mockResolvedValue('https://example.test/a.mp3');
  vi.mocked(api.changeProfile).mockImplementation(() => {
    const changed: AdminArtist = { ...artist, tracks: [{ ...track, id: 90 }] };
    vi.mocked(api.getArtist).mockResolvedValue(changed);
    return Promise.resolve(changed);
  });
  show('/admin/artists/7');
  await userEvent.click(await screen.findByRole('button', { name: 'Choose a profile' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Show tracks of Termiti' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Play Vjeran pas' }));
  expect(api.getAudioPreview).toHaveBeenCalledWith({ provider: 'deezer', externalId: '55' });
  // A profile of another artist cannot be chosen.
  expect(screen.queryByRole('button', { name: 'Choose The Termites' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Choose Termiti' }));
  expect(await screen.findByText('The tracks have been replaced.')).toBeTruthy();
  expect(api.changeProfile).toHaveBeenCalledWith(7, { provider: 'deezer', externalId: '9' });
  expect(screen.getByRole('button', { name: 'Remove Vjeran pas' })).toBeTruthy();
});

test('genres keep their order and the first one can be changed', async () => {
  vi.mocked(api.changeArtist).mockResolvedValue(artist);
  show('/admin/artists/7');
  await userEvent.click(await screen.findByRole('button', { name: 'Edit genres' }));
  await userEvent.click(screen.getByRole('button', { name: 'Put punk first' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(api.changeArtist).toHaveBeenCalledWith(7, { genreIds: [2, 1] });
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit genres' })),
  );
});

test('users are deactivated after a question, and never the administrator themselves', async () => {
  const boris = { ...admin, id: 2, displayName: 'Boris', role: 'user' as const, isActive: true };
  vi.mocked(api.getUsers).mockResolvedValue({
    users: [{ ...admin, isActive: true }, boris].map((user) => ({
      ...user,
      createdAt: '2026-12-01T00:00:00.000Z',
    })),
    total: 2,
    pageCount: 1,
  });
  vi.mocked(api.changeUserAccess).mockRejectedValueOnce(new ApiError('INTERNAL', 'It failed.'));
  show('/admin/users');
  expect(await screen.findByText('This is you.')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Deactivate: Boris' }));
  expect(api.changeUserAccess).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
  expect(await screen.findByText('It failed.')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
  expect(api.changeUserAccess).toHaveBeenLastCalledWith(2, { isActive: false });
  await waitFor(() => expect(screen.queryByText(/The user is signed out/)).toBeNull());
});

test('the player knows the tracks of both providers apart', () => {
  const track = {
    id: 1,
    title: 'A',
    coverUrl: null,
    storeUrl: null,
    previewUrl: null,
    externalId: '12',
  };
  for (const provider of ['deezer', 'itunes'] as const) {
    const { id } = toPlayerTrack({ ...track, provider });
    expect(fromPlayerId(id)).toEqual({ provider, externalId: '12' });
  }
});

test('a new challenge can use only a free drawing, and the condition decides the fields', async () => {
  const challenge: AdminChallenge = {
    id: 3,
    title: 'First steps',
    description: '1 country',
    artworkKey: 'footprint',
    metal: 'bronze',
    ruleType: 'countries_visited',
    amount: 1,
    region: null,
    continent: null,
    isActive: true,
    earnedCount: 2,
  };
  vi.mocked(api.getChallenges).mockResolvedValue({ challenges: [challenge] });
  vi.mocked(api.getRegions).mockResolvedValue({
    regions: [{ ...balkans, slug: 'balkans', kind: 'main', countries: [] }],
  });
  vi.mocked(api.addChallenge).mockResolvedValue(3);
  vi.mocked(api.getChallenge).mockResolvedValue(challenge);
  show('/admin/challenges');
  const row = await screen.findByRole('row', { name: /First steps/ });
  expect(within(row).getByText('Countries heard: 1')).toBeTruthy();

  await userEvent.click(screen.getByRole('link', { name: 'Add challenge' }));
  expect(await screen.findByRole('radio', { name: 'Compass' })).toBeTruthy();
  expect(screen.queryByRole('radio', { name: 'Footprint' })).toBeNull();
  expect(screen.queryByLabelText('Region')).toBeNull();
  await userEvent.type(screen.getByLabelText('Title'), 'Tour');
  await userEvent.type(screen.getByLabelText(/Description/), '4 countries');
  await userEvent.selectOptions(screen.getByLabelText('Condition'), 'Countries of one region');
  await userEvent.type(screen.getByLabelText('Countries'), '4');
  await userEvent.click(screen.getByRole('button', { name: 'Add challenge' }));
  expect(screen.getByText('Choose a region.')).toBeTruthy();
  expect(screen.getByText('Choose a drawing.')).toBeTruthy();

  await userEvent.selectOptions(screen.getByLabelText('Region'), 'Balkans');
  await userEvent.selectOptions(screen.getByLabelText('Metal'), 'Gold');
  await userEvent.click(screen.getByRole('radio', { name: 'Footprint' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add challenge' }));
  await waitFor(() =>
    expect(api.addChallenge).toHaveBeenCalledWith({
      title: 'Tour',
      description: '4 countries',
      ruleType: 'region_countries',
      region: 'balkans',
      amount: 4,
      metal: 'gold',
      artworkKey: 'footprint',
    }),
  );
  // Someone has the badge, so the challenge can only be switched off.
  expect(await screen.findByRole('button', { name: 'Switch off' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
});
