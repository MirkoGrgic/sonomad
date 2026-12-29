import type { FilterOption } from '@sonomad/shared';
import { IconCheck, IconSearch } from '@tabler/icons-react';
import { useState } from 'react';
import { plain } from '../../lib/text.ts';
import { optionLabel } from './activeFilters.ts';

/** Shorter lists can be read at a glance. */
const SEARCH_FROM = 9;

interface OptionListProps {
  label: string;
  options: FilterOption[];
  selected: string | undefined;
  onChoose: (option: FilterOption) => void;
}

export function OptionList({ label, options, selected, onChoose }: OptionListProps) {
  const [search, setSearch] = useState('');
  const hasSearch = options.length >= SEARCH_FROM;
  const found = options.filter(({ name }) => plain(name).includes(plain(search.trim())));

  return (
    <>
      {hasSearch && (
        <label className="mb-2 flex shrink-0 items-center gap-2 border border-stripe-1 px-2 focus-within:border-text">
          <IconSearch size={20} aria-hidden />
          <input
            type="text"
            aria-label={`Search: ${label}`}
            placeholder="Search"
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="min-h-10 w-full min-w-0 outline-none placeholder:text-stripe-1"
          />
        </label>
      )}
      <ul
        aria-label={label}
        className="min-h-0 overflow-y-auto pr-2 [scrollbar-color:var(--color-text)_transparent] [scrollbar-width:thin]"
      >
        {found.map((option, index) => {
          const isSelected = option.value === selected;
          return (
            <li key={option.value} className="border-t border-stripe-3 first:border-t-0">
              <button
                type="button"
                aria-current={isSelected}
                autoFocus={!hasSearch && index === 0}
                onClick={() => onChoose(option)}
                className={`flex min-h-11 w-full cursor-pointer items-center gap-2 py-1 text-left underline-offset-4 -outline-offset-2! hover:underline ${isSelected ? 'font-semibold' : ''}`}
              >
                {isSelected && <IconCheck size={20} className="shrink-0" aria-hidden />}
                <span className="min-w-0 flex-1 wrap-anywhere">{optionLabel(option.name)}</span>
                <span className="tabular-nums">
                  {option.count}
                  <span className="sr-only"> artists</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {found.length === 0 && <p className="py-2">Nothing has this name.</p>}
    </>
  );
}
