import type { User } from '@sonomad/shared';
import { useQuery } from '@tanstack/react-query';
import { getCurrentUser } from '../../api/account.ts';

export const userKey = ['me'];

/** The signed-in user, null for a guest, or undefined until it is known. */
export function useUser(): User | null | undefined {
  const { data, isError } = useQuery({
    queryKey: userKey,
    queryFn: ({ signal }) => getCurrentUser(signal),
    staleTime: Infinity,
  });
  return isError ? null : data?.user;
}
