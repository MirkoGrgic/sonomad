import { IconX } from '@tabler/icons-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getGenres } from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { Button } from '../../components/Button.tsx';
import { FormButtons } from '../../components/FormButtons.tsx';
import { LinkButton } from '../../components/LinkButton.tsx';
import { sentenceCase } from '../../lib/text.ts';
import { SearchField } from './SearchField.tsx';

interface Genre {
  id: number;
  name: string;
}

interface GenrePickerProps {
  genres: Genre[];
  onSave: (genreIds: number[]) => Promise<unknown>;
  onCancel: () => void;
}

const MAX_GENRES = 10;
const FOUND = 8;

/** Chooses genres in their order. The first one is shown to visitors. */
export function GenrePicker({ genres, onSave, onCancel }: GenrePickerProps) {
  const [chosen, setChosen] = useState(genres.slice(0, MAX_GENRES));
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [isPending, setIsPending] = useState(false);
  const { data } = useQuery({
    queryKey: ['admin', 'genres', { q: search, page: 1 }],
    queryFn: ({ signal }) => getGenres({ q: search }, signal),
    enabled: search !== '',
    placeholderData: keepPreviousData,
  });
  const found = search
    ? (data?.genres ?? []).filter(({ id }) => !chosen.some((genre) => genre.id === id))
    : [];

  const save = async () => {
    if (isPending) return;
    setIsPending(true);
    try {
      await onSave(chosen.map((genre) => genre.id));
    } catch (failure) {
      setError(messageOf(failure));
      setIsPending(false);
    }
  };

  return (
    <form
      noValidate
      aria-label="Genres"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
    >
      <p className="font-semibold">Genres</p>
      <p className="text-small">Visitors see the first one.</p>
      <ol aria-label="Chosen genres" className="mt-2 mb-3 max-w-105 empty:hidden">
        {chosen.map((genre, index) => (
          <li key={genre.id} className="flex items-center gap-4 border-t border-stripe-3">
            <span className={`flex-1 ${index === 0 ? 'font-semibold' : ''}`}>
              {sentenceCase(genre.name)}
            </span>
            {index > 0 && (
              <LinkButton
                aria-label={`Put ${genre.name} first`}
                onClick={() => setChosen([genre, ...chosen.filter((item) => item !== genre)])}
              >
                Put first
              </LinkButton>
            )}
            <Button
              face="var(--color-bg)"
              ink="var(--color-text)"
              className="flex size-11 shrink-0 items-center justify-center"
              aria-label={`Remove ${genre.name}`}
              onClick={() => setChosen(chosen.filter((item) => item !== genre))}
            >
              <IconX size={20} aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      {chosen.length < MAX_GENRES && (
        <>
          <SearchField
            key={chosen.length}
            label="Find a genre to add"
            value=""
            onChange={setSearch}
            className="max-w-105"
          />
          <ul aria-label="Found genres" className="max-w-105">
            {found.slice(0, FOUND).map((genre) => (
              <li key={genre.id} className="border-t border-stripe-3 first:border-t-0">
                <button
                  type="button"
                  className="min-h-11 w-full cursor-pointer px-2 text-left underline-offset-4 hover:underline"
                  onClick={() => {
                    setChosen([...chosen, { id: genre.id, name: genre.name }]);
                    setSearch('');
                  }}
                >
                  {sentenceCase(genre.name)}
                  {genre.parent && <span className="text-small"> in {genre.parent.name}</span>}
                </button>
              </li>
            ))}
          </ul>
          {search && data && found.length === 0 && <p className="py-2">Nothing has this name.</p>}
        </>
      )}
      <p role="alert" className="mt-3 empty:hidden">
        {error}
      </p>
      <FormButtons action="Save" isPending={isPending} onCancel={onCancel} />
    </form>
  );
}
