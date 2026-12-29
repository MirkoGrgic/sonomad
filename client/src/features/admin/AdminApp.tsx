import { useQuery } from '@tanstack/react-query';
import { IconX } from '@tabler/icons-react';
import { type CSSProperties, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, Route, Routes, useOutletContext } from 'react-router';
import { getAudioPreview, getReviewCounts } from '../../api/admin.ts';
import type { SignInState } from '../account/signInState.ts';
import { useUser } from '../account/useUser.ts';
import { createPlayer, type Player } from '../player/createPlayer.ts';
import { AddArtistPage } from './AddArtistPage.tsx';
import { AddChallengePage } from './AddChallengePage.tsx';
import { AddGenrePage } from './AddGenrePage.tsx';
import { AddRegionPage } from './AddRegionPage.tsx';
import { ArtistPage } from './ArtistPage.tsx';
import { ArtistsPage } from './ArtistsPage.tsx';
import { ChallengePage } from './ChallengePage.tsx';
import { ChallengesPage } from './ChallengesPage.tsx';
import { CountriesPage } from './CountriesPage.tsx';
import { CountryPage } from './CountryPage.tsx';
import { GenrePage } from './GenrePage.tsx';
import { GenresPage } from './GenresPage.tsx';
import { fromPlayerId } from './playerIds.ts';
import { RegionPage } from './RegionPage.tsx';
import { RegionsPage } from './RegionsPage.tsx';
import { ReviewPage } from './ReviewPage.tsx';
import { UsersPage } from './UsersPage.tsx';

const signInState: SignInState = { next: '/admin' };
const pages = ['Artists', 'Review', 'Genres', 'Regions', 'Countries', 'Challenges', 'Users'];

export default function AdminApp() {
  const user = useUser();
  if (user === undefined) return null;
  if (user?.role !== 'admin') {
    return (
      <main className="p-5">
        <h1 className="mb-4 font-display text-large leading-none font-extrabold">Sonomad</h1>
        {user ? (
          <p>Only administrators can open this page. {linkTo('/', 'Back to the globe')}</p>
        ) : (
          <p>{linkTo('/sign-in', 'Sign in', signInState)} as an administrator to continue.</p>
        )}
      </main>
    );
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="artists" replace />} />
        <Route path="artists" element={<ArtistsPage />} />
        <Route path="artists/new" element={<AddArtistPage />} />
        <Route path="artists/:id" element={<ArtistPage />} />
        <Route path="review" element={<Navigate to="former" replace />} />
        <Route path="review/:kind" element={<ReviewPage />} />
        <Route path="genres" element={<GenresPage />} />
        <Route path="genres/new" element={<AddGenrePage />} />
        <Route path="genres/:id" element={<GenrePage />} />
        <Route path="regions" element={<RegionsPage />} />
        <Route path="regions/new" element={<AddRegionPage />} />
        <Route path="regions/:id" element={<RegionPage />} />
        <Route path="countries" element={<CountriesPage />} />
        <Route path="countries/:code" element={<CountryPage />} />
        <Route path="challenges" element={<ChallengesPage />} />
        <Route path="challenges/new" element={<AddChallengePage />} />
        <Route path="challenges/:id" element={<ChallengePage />} />
        <Route path="users" element={<UsersPage userId={user.id} />} />
        <Route path="*" element={<p>This page does not exist.</p>} />
      </Route>
    </Routes>
  );
}

const linkTo = (to: string, text: string, state?: SignInState) => (
  <Link
    to={to}
    state={state}
    className="font-semibold underline underline-offset-4 hover:no-underline"
  >
    {text}
  </Link>
);

interface LayoutContext {
  player: Player;
  setColor: (color: string | null) => void;
}

/** The player of the administration. It stops when another page opens. */
export function useAdminPlayer(): Player {
  const { player } = useOutletContext<LayoutContext>();
  useEffect(() => () => player.stop(), [player]);
  return player;
}

/** The sidebar takes the colour of the region while the page is open. */
export function useSidebarColor(color: string | null | undefined): void {
  const { setColor } = useOutletContext<LayoutContext>();
  useEffect(() => {
    setColor(color ?? null);
    return () => setColor(null);
  }, [color, setColor]);
}

function Layout() {
  const [player] = useState(() =>
    createPlayer(new Audio(), (id) => getAudioPreview(fromPlayerId(id))),
  );
  const [color, setColor] = useState<string | null>(null);
  const counts = useQuery({
    queryKey: ['admin', 'review', 'counts'],
    queryFn: ({ signal }) => getReviewCounts(signal),
  });
  const waiting =
    counts.data && counts.data.former + counts.data.differs + counts.data.audio;

  return (
    <div
      className="region-colors fixed inset-0 flex"
      style={{ '--region': color ?? 'var(--color-stripe-1)' } as CSSProperties}
    >
      <nav
        aria-label="Administration"
        className="w-62 shrink-0 overflow-y-auto bg-(--region) text-text-on-region transition-colors duration-300"
      >
        <h1 className="mt-5 mb-9 px-6 font-display text-large leading-none font-extrabold">
          Sonomad
        </h1>
        <ul>
          {pages.map((page) => (
            <li key={page}>
              <NavLink
                to={`/admin/${page.toLowerCase()}`}
                className={({ isActive }) =>
                  `flex min-h-13 items-center justify-between px-6 text-medium underline-offset-4 -outline-offset-4! ${isActive ? 'bg-text-on-region font-semibold text-(--region)' : 'hover:underline'}`
                }
              >
                {page}
                {page === 'Review' && waiting !== undefined && (
                  <span className="text-base tabular-nums">
                    {waiting.toLocaleString('en')}
                    <span className="sr-only"> artists wait</span>
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="w-3 shrink-0 bg-(--shade-1) transition-colors duration-300" />
      <div className="w-2 shrink-0 bg-(--shade-2) transition-colors duration-300" />
      <main className="relative min-w-0 flex-1 overflow-y-auto px-12 pt-5 pb-12 [scrollbar-color:var(--color-text)_transparent] [scrollbar-width:thin]">
        <Link
          to="/"
          aria-label="Close administration"
          className="swap-button float-right -mr-7 flex size-11 items-center justify-center"
          style={{ '--face': 'var(--color-bg)', '--ink': 'var(--color-text)' } as CSSProperties}
        >
          <IconX aria-hidden />
        </Link>
        <Outlet context={{ player, setColor } satisfies LayoutContext} />
      </main>
    </div>
  );
}
