import type { FilterName } from '@sonomad/shared';
import {
  IconAdjustmentsHorizontal,
  IconArrowLeft,
  IconChevronRight,
  IconX,
} from '@tabler/icons-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { getFilterOptions } from '../../api/filters.ts';
import { Button } from '../../components/Button.tsx';
import {
  type ActiveFilters,
  filterLabels,
  filterNames,
  optionLabel,
  toFilters,
  without,
} from './activeFilters.ts';
import { OptionList } from './OptionList.tsx';

interface FilterMenuProps {
  active: ActiveFilters;
  onChange: (active: ActiveFilters) => void;
  /** True while the menu turns back into the button. */
  isClosing: boolean;
  /** Width of the button that turns into the menu. */
  buttonWidth: number;
  onClose: () => void;
  /** Opens the panel of the chosen country. */
  onShowCountry: (code: string) => void;
}

export function FilterMenu(props: FilterMenuProps) {
  const { active, onChange, isClosing, buttonWidth, onClose, onShowCountry } = props;
  const [list, setList] = useState<FilterName | null>(null);
  const menu = useRef<HTMLElement>(null);
  const filters = toFilters(active);
  const options = useQuery({
    queryKey: ['filters', filters],
    queryFn: ({ signal }) => getFilterOptions(filters, signal),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: 1,
  });

  /** The row that takes the focus once it is on the screen. */
  const nextRow = useRef<FilterName>(undefined);
  useEffect(() => {
    if (!nextRow.current) return;
    menu.current?.querySelector<HTMLElement>(`[data-filter="${nextRow.current}"]`)?.focus();
    nextRow.current = undefined;
  });
  const focusRow = (name: FilterName) => {
    nextRow.current = name;
  };
  const back = () => {
    if (list) focusRow(list);
    setList(null);
  };
  const country = active.country;

  return (
    <section
      ref={menu}
      aria-label="Filters"
      inert={isClosing}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        if (list) back();
        else onClose();
      }}
      className={`filter-menu absolute right-5 bottom-5 flex max-h-[min(36rem,calc(100%-2.5rem))] w-80 flex-col border-2 border-text bg-bg ${isClosing ? 'is-closed' : ''}`}
      style={{ '--button-width': `${buttonWidth}px` } as CSSProperties}
    >
      <div
        className={`flex min-h-0 flex-col px-3 pb-2 transition-opacity duration-150 starting:opacity-0 ${isClosing ? 'opacity-0' : 'delay-100'}`}
      >
        <div className="flex shrink-0 items-center justify-between py-1">
          {list ? (
            <button
              type="button"
              onClick={back}
              aria-label={`${filterLabels[list]}, back to all filters`}
              className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold underline-offset-4 hover:underline"
            >
              <IconArrowLeft size={20} aria-hidden />
              {filterLabels[list]}
            </button>
          ) : (
            <h2 className="flex items-center gap-2 font-semibold">
              <IconAdjustmentsHorizontal size={20} aria-hidden />
              Filters
            </h2>
          )}
          <Button
            face="var(--color-bg)"
            ink="var(--color-text)"
            className="-mr-2 flex size-11 items-center justify-center"
            aria-label="Close filters"
            autoFocus
            onClick={onClose}
          >
            <IconX aria-hidden />
          </Button>
        </div>

        {options.isError && (
          <p role="alert" className="pb-2">
            The filters could not be loaded. Check that the server is running.{' '}
            <button
              type="button"
              className="cursor-pointer underline hover:no-underline"
              onClick={() => void options.refetch()}
            >
              Try again
            </button>
          </p>
        )}

        {list ? (
          <OptionList
            key={list}
            label={filterLabels[list]}
            options={options.data?.[list] ?? []}
            selected={active[list]?.value}
            onChoose={({ value, name }) => {
              onChange({ ...active, [list]: { value, name } });
              back();
            }}
          />
        ) : (
          <>
            <ul className="-mx-2 min-h-0 overflow-y-auto px-2">
              {filterNames.map((name) => {
                const chosen = active[name];
                const isEmpty = !chosen && !options.data?.[name].length;
                return (
                  <li key={name} className="flex items-center border-t border-stripe-3">
                    <button
                      type="button"
                      data-filter={name}
                      disabled={isEmpty}
                      onClick={() => setList(name)}
                      className="-ml-1 flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 px-1 py-1 text-left underline-offset-4 -outline-offset-2! hover:underline disabled:cursor-default disabled:text-stripe-1 disabled:no-underline"
                    >
                      <span className="shrink-0">{filterLabels[name]}</span>
                      {chosen && (
                        <span className="min-w-0 text-right font-semibold wrap-anywhere">
                          {optionLabel(chosen.name)}
                        </span>
                      )}
                      {!chosen && !isEmpty && <IconChevronRight size={20} aria-hidden />}
                    </button>
                    {chosen && (
                      <Button
                        face="var(--color-bg)"
                        ink="var(--color-text)"
                        className="-mr-2 flex size-11 shrink-0 items-center justify-center"
                        aria-label={`Remove ${filterLabels[name].toLowerCase()}: ${optionLabel(chosen.name)}`}
                        onClick={() => {
                          onChange(without(active, name));
                          focusRow(name);
                        }}
                      >
                        <IconX size={20} aria-hidden />
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            {Object.keys(active).length > 0 && (
              <div className="flex shrink-0 items-center justify-between gap-4 border-t border-stripe-3">
                <button
                  type="button"
                  className="min-h-11 cursor-pointer underline underline-offset-4 hover:no-underline"
                  onClick={() => {
                    onChange({});
                    focusRow(filterNames[0]);
                  }}
                >
                  Clear all
                </button>
                {country && (
                  <button
                    type="button"
                    className="min-h-11 cursor-pointer text-right underline underline-offset-4 hover:no-underline"
                    onClick={() => onShowCountry(country.value)}
                  >
                    About {country.name}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
