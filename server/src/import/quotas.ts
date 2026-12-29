export const MAX_PUBLISHED_PER_COUNTRY = 500;
/** More artists than will be published, because many have no preview. */
export const MAX_CANDIDATES_PER_COUNTRY = 2000;
const MIN_PER_GROUP = 10;

/**
 * Divides `limit` places between groups in proportion to their size. A group gets at least 10
 * places, or its full size if it is smaller.
 */
export function divideQuota<K>(sizes: Map<K, number>, limit: number): Map<K, number> {
  const total = sum(sizes.values());
  if (total <= limit) return new Map(sizes);

  const quotas = new Map<K, number>();
  const open = new Map(sizes);
  let places = limit;
  // Groups with a small share get the minimum. The rest is divided again, until nothing changes.
  for (let changed = true; changed; ) {
    changed = false;
    const ratio = places / sum(open.values());
    for (const [group, size] of open) {
      const minimum = Math.min(size, MIN_PER_GROUP);
      if (size * ratio > minimum) continue;
      quotas.set(group, minimum);
      open.delete(group);
      places -= minimum;
      changed = true;
    }
  }

  const ratio = places / sum(open.values());
  const byRemainder = [...open]
    .map(([group, size]) => ({ group, exact: size * ratio }))
    .sort((a, b) => (b.exact % 1) - (a.exact % 1));
  let left = places - sum(byRemainder.map(({ exact }) => Math.floor(exact)));
  for (const { group, exact } of byRemainder) {
    quotas.set(group, Math.floor(exact) + (left > 0 ? 1 : 0));
    left -= 1;
  }
  return quotas;
}

function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
