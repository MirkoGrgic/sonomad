import { useSyncExternalStore } from 'react';

const query = () => window.matchMedia('(prefers-reduced-motion: reduce)');

function subscribe(update: () => void) {
  const list = query();
  list.addEventListener('change', update);
  return () => list.removeEventListener('change', update);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => query().matches);
}
