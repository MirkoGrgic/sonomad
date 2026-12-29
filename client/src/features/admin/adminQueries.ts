import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { getChallenges, getCountries, getRegions, type ListQuery } from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';

/** Changes appear everywhere, also on the globe. Only what is on the screen is read again. */
export function useRefresh(): () => Promise<void> {
  const client = useQueryClient();
  return async () => {
    // Searches at the audio providers are limited, so they are repeated only when needed.
    const isSearch = (key: unknown) => key === 'profiles' || key === 'profileTracks';
    await Promise.all([
      client.invalidateQueries({ queryKey: ['admin', 'profiles'], refetchType: 'none' }),
      client.invalidateQueries({ predicate: ({ queryKey }) => !isSearch(queryKey[1]) }),
    ]);
  };
}

/** Runs a change that has no form, and keeps the message if it fails. */
export function useAction() {
  const refresh = useRefresh();
  const [error, setError] = useState('');
  const run = async (change: () => Promise<unknown>): Promise<boolean> => {
    setError('');
    try {
      await change();
      await refresh();
      return true;
    } catch (failure) {
      setError(messageOf(failure));
      return false;
    }
  };
  return { run, error };
}

export const useCountries = () =>
  useQuery({
    queryKey: ['admin', 'countries'],
    queryFn: ({ signal }) => getCountries(signal),
  });

export const useRegions = () =>
  useQuery({ queryKey: ['admin', 'regions'], queryFn: ({ signal }) => getRegions(signal) });

export const useChallenges = () =>
  useQuery({
    queryKey: ['admin', 'challenges'],
    queryFn: ({ signal }) => getChallenges(signal),
  });

/** The filters and the page of a list are in the address, so "Back" returns to the same place. */
export function useListAddress(names: string[]) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const query: ListQuery = {
    ...Object.fromEntries(names.map((name) => [name, params.get(name) ?? undefined])),
    page,
  };
  const set = (name: string, value: string) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(name, value);
        else next.delete(name);
        // Another filter means another first page.
        if (name !== 'page') next.delete('page');
        return next;
      },
      { replace: name !== 'page' },
    );
  return { query, page, value: (name: string) => params.get(name) ?? '', set };
}
