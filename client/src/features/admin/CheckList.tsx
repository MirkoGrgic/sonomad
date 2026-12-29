import { IconSquare, IconSquareCheckFilled } from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { messageOf } from '../../api/request.ts';
import { FormButtons } from '../../components/FormButtons.tsx';
import { plain } from '../../lib/text.ts';
import { SearchField } from './SearchField.tsx';

interface Option<T> {
  value: T;
  name: string;
  label?: ReactNode;
}

interface CheckListProps<T> {
  label: string;
  /** When a heading already says it. */
  hidesLabel?: boolean;
  options: Option<T>[];
  selected: T[];
  onSave: (selected: T[]) => Promise<unknown>;
  onCancel: () => void;
}

/** Shorter lists can be read at a glance. */
const SEARCH_FROM = 20;

/** Chooses several values and saves them together. */
export function CheckList<T extends string | number>(props: CheckListProps<T>) {
  const { label, hidesLabel = false, options, selected, onSave, onCancel } = props;
  const [chosen, setChosen] = useState(selected);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [isPending, setIsPending] = useState(false);
  const found = options.filter(({ name }) => plain(name).includes(plain(search)));
  const save = async () => {
    if (isPending) return;
    setIsPending(true);
    try {
      await onSave(chosen);
    } catch (failure) {
      setError(messageOf(failure));
      setIsPending(false);
    }
  };
  return (
    <form
      noValidate
      aria-label={label}
      className="max-w-105"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
    >
      {!hidesLabel && <p className="mb-2 font-semibold">{label}</p>}
      {options.length >= SEARCH_FROM && (
        <SearchField label="Search by name" value={search} onChange={setSearch} className="mb-2" />
      )}
      <ul className="max-h-80 overflow-y-auto [scrollbar-color:var(--color-text)_transparent] [scrollbar-width:thin]">
        {found.map(({ value, name, label: content }) => {
          const isChosen = chosen.includes(value);
          const Icon = isChosen ? IconSquareCheckFilled : IconSquare;
          return (
            <li key={value} className="border-t border-stripe-3 first:border-t-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={isChosen}
                onClick={() =>
                  setChosen(isChosen ? chosen.filter((item) => item !== value) : [...chosen, value])
                }
                className="flex min-h-11 w-full cursor-pointer items-center gap-2 text-left underline-offset-4 -outline-offset-2! hover:underline"
              >
                <Icon size={20} className="shrink-0" aria-hidden />
                {content ?? name}
              </button>
            </li>
          );
        })}
      </ul>
      <p role="alert" className="mt-2 empty:hidden">
        {error}
      </p>
      <FormButtons action="Save" isPending={isPending} onCancel={onCancel} />
    </form>
  );
}
