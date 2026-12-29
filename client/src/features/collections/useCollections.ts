import type { Collections } from '@sonomad/shared';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getCollections, setSaved } from '../../api/collections.ts';
import { announceBadges } from '../badges/newBadges.ts';

/** Also the start of the keys of single collections. */
export const collectionsKey = ['collections'];
const savingKey = ['saving'];

export function useCollections(isSignedIn: boolean) {
  return useQuery({
    queryKey: collectionsKey,
    queryFn: ({ signal }) => getCollections(signal),
    enabled: isSignedIn,
    staleTime: 60_000,
  });
}

interface Change {
  collectionId: number;
  artistId: number;
  isSaved: boolean;
}

/** Adds or removes an artist. The screen changes at once, and back if the server refuses. */
export function useSaving() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: savingKey,
    // Two quick presses reach the server in their order.
    scope: { id: 'saving' },
    mutationFn: (change: Change) =>
      setSaved(change.collectionId, change.artistId, change.isSaved),
    onMutate: async (change) => {
      await client.cancelQueries({ queryKey: collectionsKey });
      const previous = client.getQueryData<Collections>(collectionsKey);
      client.setQueryData<Collections>(collectionsKey, (data) => data && apply(data, change));
      return previous;
    },
    onSuccess: (badges) => announceBadges(client, badges),
    onError: (_error, _change, previous) => client.setQueryData(collectionsKey, previous),
    onSettled: () => {
      if (client.isMutating({ mutationKey: savingKey }) > 1) return;
      return client.invalidateQueries({ queryKey: collectionsKey });
    },
  });
}

const apply = (
  { collections }: Collections,
  { collectionId, artistId, isSaved }: Change,
): Collections => ({
  collections: collections.map((collection) => {
    if (collection.id !== collectionId) return collection;
    const others = collection.artistIds.filter((id) => id !== artistId);
    return { ...collection, artistIds: isSaved ? [artistId, ...others] : others };
  }),
});

/** For an artist that the user wanted to save before signing in. */
export async function saveToFavourites(client: QueryClient, artistId: number): Promise<void> {
  const { collections } = await getCollections();
  const favourites = collections.find((collection) => collection.isFavourites);
  if (favourites) announceBadges(client, await setSaved(favourites.id, artistId, true));
  // The first request for the list may have started before the change. It would not be repeated.
  await client.cancelQueries({ queryKey: collectionsKey });
  await client.invalidateQueries({ queryKey: collectionsKey });
}
