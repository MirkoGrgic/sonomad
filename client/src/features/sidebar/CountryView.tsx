import type { MapCountry } from '@sonomad/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getCountry, getCountryArtists } from '../../api/countries.ts';
import { Button } from '../../components/Button.tsx';
import type { Player } from '../player/createPlayer.ts';
import { CoveredArtist } from './CoveredArtist.tsx';
import { Description } from './Description.tsx';

interface CountryViewProps {
  country: MapCountry;
  /** The artist that is covered by this panel. */
  artist: { id: number; name: string } | null;
  player: Player;
  onBack: () => void;
  onDiscover: () => void;
  onOpenArtist: (id: number) => void;
}

export function CountryView(props: CountryViewProps) {
  const { country, artist, player, onBack, onDiscover, onOpenArtist } = props;
  const details = useQuery({
    queryKey: ['country', country.code],
    queryFn: ({ signal }) => getCountry(country.code, signal),
    retry: 1,
  });
  const genres = details.data?.genres ?? [];

  return (
    <>
      {artist && (
        <CoveredArtist name={artist.name} player={player} onBack={onBack} />
      )}
      <h2 className="flex items-baseline gap-3 font-display text-title leading-none font-extrabold">
        <span className={`fi fi-${country.code.toLowerCase()} shrink-0 text-large`} aria-hidden />
        <span className="min-w-0 wrap-anywhere">{country.name}</span>
      </h2>
      <p className="mt-2 font-semibold">{country.region.name}</p>
      {details.data?.description && <Description description={details.data.description} />}
      {details.isError && (
        <p role="alert" className="mt-3">
          The country could not be loaded. Check that the server is running.
        </p>
      )}
      {country.artistCount === 0 ? (
        <p className="mt-3">No artists from this country yet.</p>
      ) : (
        <>
          <Button
            face="var(--color-text-on-region)"
            ink="var(--region)"
            className="mt-4 min-h-11 px-4 py-2 text-left font-semibold"
            onClick={onDiscover}
          >
            Discover from {country.name}
          </Button>
          {genres.length > 0 && (
            <>
              <h3 className="mt-6 font-semibold">Genres</h3>
              <p>{genres.map(({ name, count }) => `${name} ${count}`).join(', ')}</p>
            </>
          )}
          <h3 className="mt-6 font-semibold">Artists</h3>
          <ArtistList code={country.code} onOpen={onOpenArtist} />
        </>
      )}
    </>
  );
}

function ArtistList({ code, onOpen }: { code: string; onOpen: (id: number) => void }) {
  const [page, setPage] = useState(1);
  const { data } = useQuery({
    queryKey: ['country', code, 'artists', page],
    queryFn: ({ signal }) => getCountryArtists(code, page, signal),
    placeholderData: keepPreviousData,
    retry: 1,
  });
  if (!data) return null;
  const pageButton = 'min-h-11 cursor-pointer underline underline-offset-4 hover:no-underline';

  return (
    <>
      <ul>
        {data.artists.map(({ id, name }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onOpen(id)}
              className="min-h-11 w-full cursor-pointer py-1 text-left wrap-anywhere underline-offset-4 hover:underline"
            >
              {name}
            </button>
          </li>
        ))}
      </ul>
      {data.pageCount > 1 && (
        <nav aria-label="Pages of artists" className="mt-2 grid grid-cols-3 items-center">
          {page > 1 && (
            <button
              type="button"
              className={`${pageButton} text-left`}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
          )}
          <p className="col-start-2 text-center" aria-live="polite">
            Page {data.page} of {data.pageCount}
          </p>
          {page < data.pageCount && (
            <button
              type="button"
              className={`${pageButton} text-right`}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          )}
        </nav>
      )}
    </>
  );
}
