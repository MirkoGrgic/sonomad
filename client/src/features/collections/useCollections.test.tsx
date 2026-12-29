// @vitest-environment jsdom
import type { Collections } from '@sonomad/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { getCollections, setSaved } from '../../api/collections.ts';
import { createQueryClient } from '../../app/queryClient.ts';
import { saveToFavourites, useCollections } from './useCollections.ts';

vi.mock('../../api/collections.ts');

const list = (artistIds: number[]): Collections => ({
  collections: [{ id: 1, name: 'Favourites', isFavourites: true, artistIds, covers: [] }],
});

test('the heart is full even if the list was loading while the artist was saved', async () => {
  let finishOldRequest: (list: Collections) => void = () => {};
  vi.mocked(getCollections)
    .mockReturnValueOnce(new Promise((resolve) => (finishOldRequest = resolve)))
    .mockResolvedValueOnce(list([]))
    .mockResolvedValue(list([7]));
  vi.mocked(setSaved).mockResolvedValue([]);
  const client = createQueryClient();
  const { result } = renderHook(() => useCollections(true), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const saving = saveToFavourites(client, 7);
  setTimeout(() => finishOldRequest(list([])), 20);
  await saving;
  await waitFor(() => expect(result.current.data).toEqual(list([7])));
});
