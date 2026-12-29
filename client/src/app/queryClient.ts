import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/request.ts';
import { userKey } from '../features/account/useUser.ts';

export function createQueryClient(): QueryClient {
  // The session can end while the page is open, for example in another tab.
  const onError = (error: unknown) => {
    if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
      client.setQueryData(userKey, { user: null });
    }
  };
  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        // Only a missing connection can be better on the second attempt.
        retry: (count, error) =>
          count < 1 && error instanceof ApiError && error.code === 'NO_CONNECTION',
      },
    },
  });
  return client;
}
