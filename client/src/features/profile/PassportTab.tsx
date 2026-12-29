import type { Passport, Stamp } from '@sonomad/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { getPassport } from '../../api/account.ts';
import { messageOf } from '../../api/request.ts';
import { passportKey } from '../badges/newBadges.ts';
import { CountryStamp } from './CountryStamp.tsx';

const PER_PAGE = 6;

export function PassportTab() {
  const { data, error } = useQuery({
    queryKey: passportKey,
    queryFn: ({ signal }) => getPassport(signal),
  });
  if (error) return <p role="alert">{messageOf(error)}</p>;
  if (!data) return null;
  return (
    <>
      <Booklet stamps={data.stamps} />
      <div className="mt-7 grid gap-x-12 gap-y-7 @2xl:grid-cols-[2fr_1fr]">
        <Regions regions={data.regions} />
        <section aria-labelledby="genres-heard">
          <h3 id="genres-heard" className={heading}>
            Genres heard
          </h3>
          <p>{data.genres.join(', ') || 'None yet.'}</p>
        </section>
      </div>
    </>
  );
}

const heading = 'mb-3.5 font-display text-large leading-none font-extrabold';

/** Two pages lie open. The passport opens at the newest stamps. */
function Booklet({ stamps }: { stamps: Stamp[] }) {
  const spreads = Math.max(1, Math.ceil(stamps.length / (2 * PER_PAGE)));
  const [chosen, setChosen] = useState<number | null>(null);
  const spread = chosen ?? spreads - 1;
  const turning = useRef<HTMLDivElement>(null);
  // The last pages have no "Next pages", so the focus moves to the other button.
  useEffect(() => {
    if (chosen === null || document.activeElement !== document.body) return;
    turning.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [chosen]);
  const left = spread * 2;
  const pages = [left, left + 1].map((page) =>
    stamps.slice(page * PER_PAGE, (page + 1) * PER_PAGE),
  );
  const turn = 'min-h-11 cursor-pointer font-semibold underline underline-offset-4 hover:no-underline';
  return (
    <section aria-label="Stamps">
      <div className="relative grid bg-sea @2xl:min-h-79 @2xl:grid-cols-2">
        {pages.map((page, index) => (
          <ul
            key={index}
            aria-label={`Page ${left + index + 1}`}
            className="grid grid-cols-3 content-start justify-items-center gap-y-4.5 px-2.5 py-6 empty:hidden @2xl:empty:grid"
          >
            {page.map((stamp) => (
              <li key={stamp.code} className="w-full max-w-37.5">
                <CountryStamp stamp={stamp} />
              </li>
            ))}
          </ul>
        ))}
        <span
          className="absolute inset-y-0 left-1/2 hidden border-l-2 border-dashed border-bg @2xl:block"
          aria-hidden
        />
        {stamps.length === 0 && (
          <p className="px-6 py-6 @2xl:absolute @2xl:inset-y-0 @2xl:left-0 @2xl:w-1/2">
            No stamps yet. Listen to an artist for 10 seconds to get the stamp of the country.
          </p>
        )}
      </div>
      {spreads > 1 && (
        <div ref={turning} className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-x-4">
          <span>
            {spread > 0 && (
              <button type="button" className={turn} onClick={() => setChosen(spread - 1)}>
                Previous pages
              </button>
            )}
          </span>
          <p role="status" className="text-center">
            Pages {left + 1} and {left + 2} of {spreads * 2}
          </p>
          <span className="text-right">
            {spread < spreads - 1 && (
              <button type="button" className={turn} onClick={() => setChosen(spread + 1)}>
                Next pages
              </button>
            )}
          </span>
        </div>
      )}
    </section>
  );
}

function Regions({ regions }: { regions: Passport['regions'] }) {
  return (
    <section aria-labelledby="region-progress">
      <h3 id="region-progress" className={heading}>
        Regions
      </h3>
      <ul className="gap-x-8 @md:columns-2">
        {regions.map(({ slug, name, color, visited, total }) => (
          <li key={slug} className="mb-3 break-inside-avoid">
            <span className="flex justify-between gap-4">
              {name}
              <span className="font-semibold whitespace-nowrap tabular-nums">
                {visited} of {total}
              </span>
            </span>
            <span className="mt-1 block h-1.5 bg-sea" aria-hidden>
              <span
                className="block h-full"
                style={{ width: `${(100 * visited) / Math.max(1, total)}%`, backgroundColor: color }}
              />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
