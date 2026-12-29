// @vitest-environment jsdom
import type { FilterOptions } from '@sonomad/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getFilterOptions } from '../../api/filters.ts';
import type { ActiveFilters } from './activeFilters.ts';
import { FilterMenu } from './FilterMenu.tsx';
import { FilterTags } from './FilterTags.tsx';

vi.mock('../../api/filters.ts');

const option = (value: string, name: string, count = 1) => ({ value, name, count });
const options: FilterOptions = {
  continent: [option('Europe', 'Europe')],
  region: [option('balkans', 'Balkans')],
  country: [
    option('CI', "Côte d'Ivoire", 9),
    ...Array.from({ length: 9 }, (_, i) => option(`A${i}`, `Other ${i}`)),
  ],
  genre: [option('rock', 'Rock', 12), option('folk', 'Folk', 3)],
  subgenre: [],
  type: [option('solo', 'solo'), option('band', 'band')],
};
const onClose = vi.fn();
const onShowCountry = vi.fn();
let current: ActiveFilters;

function Menu({ start }: { start: ActiveFilters }) {
  const [active, setActive] = useState(start);
  const change = (next: ActiveFilters) => {
    current = next;
    setActive(next);
  };
  return (
    <FilterMenu
      active={active}
      onChange={change}
      isClosing={false}
      buttonWidth={100}
      onClose={onClose}
      onShowCountry={onShowCountry}
    />
  );
}

async function open(start: ActiveFilters = {}) {
  current = start;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Menu start={start} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(button(/^Genre/).disabled).toBe(false));
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });

beforeEach(() => void vi.mocked(getFilterOptions).mockResolvedValue(options));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test('a value is chosen from a list, and the menu returns to all filters', async () => {
  const user = userEvent.setup();
  await open();
  await user.click(button('Genre'));
  await user.click(button(/^Rock/));
  expect(current).toEqual({ genre: { value: 'rock', name: 'Rock' } });
  expect(button(/^Genre/).textContent).toContain('Rock');
  // The options are asked for again, with the chosen value.
  expect(vi.mocked(getFilterOptions).mock.lastCall?.[0]).toEqual({ genre: 'rock' });
});

test('long lists can be searched without accents', async () => {
  const user = userEvent.setup();
  await open();
  await user.click(button('Country'));
  await user.type(screen.getByRole('textbox', { name: 'Search: Country' }), 'cote');
  expect(within(screen.getByRole('list', { name: 'Country' })).getAllByRole('button')).toHaveLength(1);
});

test('a filter without values cannot be opened', async () => {
  await open();
  expect(button('Subgenre').disabled).toBe(true);
});

test('one filter is removed by its x, and all by "Clear all"', async () => {
  const user = userEvent.setup();
  await open({
    genre: { value: 'rock', name: 'Rock' },
    country: { value: 'CI', name: "Côte d'Ivoire" },
  });
  await user.click(button("About Côte d'Ivoire"));
  expect(onShowCountry).toHaveBeenCalledWith('CI');
  await user.click(button('Remove genre: Rock'));
  expect(Object.keys(current)).toEqual(['country']);
  await user.click(button('Clear all'));
  expect(current).toEqual({});
  expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull();
});

test('the Escape key first leaves the list and then the menu', async () => {
  const user = userEvent.setup();
  await open();
  await user.click(button('Genre'));
  await user.keyboard('{Escape}');
  expect(button('Genre')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toBe(button('Genre')));
  await user.keyboard('{Escape}');
  expect(onClose).toHaveBeenCalledOnce();
});

test('each tag removes only its own filter', async () => {
  const onRemove = vi.fn();
  render(
    <FilterTags
      active={{ genre: { value: 'rock', name: 'Rock' }, type: { value: 'solo', name: 'solo' } }}
      onRemove={onRemove}
    />,
  );
  await userEvent.click(button('Remove solo or band: Solo artist'));
  expect(onRemove).toHaveBeenCalledExactlyOnceWith('type');
  expect(screen.queryByText('Clear all')).toBeNull();
});
