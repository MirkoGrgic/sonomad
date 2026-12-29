import type { Badge, RuleType } from '@sonomad/shared';
import { type QueryClient, skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

export const passportKey = ['passport'];
export const badgesKey = ['badges'];
/** The badges that wait for their notice. */
const waitingKey = ['newBadges'];

/** Shows a notice for each badge, and reads the badges and the passport again. */
export function announceBadges(client: QueryClient, badges: Badge[]): void {
  void client.invalidateQueries({ queryKey: badgesKey });
  void client.invalidateQueries({ queryKey: passportKey });
  if (badges.length === 0) return;
  client.setQueryData<Badge[]>(waitingKey, (waiting = []) => [...waiting, ...badges]);
}

export function useNewBadges() {
  const client = useQueryClient();
  const { data: waiting = [] } = useQuery<Badge[]>({ queryKey: waitingKey, queryFn: skipToken });
  return {
    waiting,
    dismissFirst: () =>
      client.setQueryData<Badge[]>(waitingKey, (badges = []) => badges.slice(1)),
    dismissAll: () => client.setQueryData<Badge[]>(waitingKey, []),
  };
}

/** Everything about the badges and stamps of a user who leaves. */
export function forgetBadges(client: QueryClient): void {
  for (const queryKey of [passportKey, badgesKey, waitingKey]) client.removeQueries({ queryKey });
}

const verbs: Partial<Record<RuleType, string>> = {
  listens_total: 'completed',
  long_haul: 'crossed',
  collection_countries: 'made',
};

/** For example "You have heard 5 countries." */
export function describeSuccess({ ruleType, description }: Badge): string {
  const condition = description.replace(/^(A|An|The|One) /, (word) => word.toLowerCase());
  return `You have ${verbs[ruleType] ?? 'heard'} ${condition.replace(/\.$/, '')}.`;
}
