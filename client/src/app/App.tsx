import type { FilterName, MapCountry } from '@sonomad/shared';
import { IconAdjustmentsHorizontal } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { refreshPreview } from '../api/discoveries.ts';
import { getMap } from '../api/map.ts';
import { Button } from '../components/Button.tsx';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import { AccountView } from '../features/account/AccountView.tsx';
import { readSignInState } from '../features/account/signInState.ts';
import { useUser } from '../features/account/useUser.ts';
import { BadgeNotice } from '../features/badges/BadgeNotice.tsx';
import { announceBadges } from '../features/badges/newBadges.ts';
import { saveToFavourites } from '../features/collections/useCollections.ts';
import type { Problem } from '../features/discovery/discoveryReducer.ts';
import { useDiscovery } from '../features/discovery/useDiscovery.ts';
import { type ActiveFilters, toFilters, without } from '../features/filters/activeFilters.ts';
import { FilterMenu } from '../features/filters/FilterMenu.tsx';
import { FilterTags } from '../features/filters/FilterTags.tsx';
import { useMenu } from '../lib/useMenu.ts';
import { createPlayer } from '../features/player/createPlayer.ts';
import { recordListens } from '../features/player/recordListens.ts';
import { ProfilePage } from '../features/profile/ProfilePage.tsx';
import { ArtistView } from '../features/sidebar/ArtistView.tsx';
import { CountryView } from '../features/sidebar/CountryView.tsx';
import { CLOSED_WIDTH, OPEN_WIDTH, Sidebar } from '../features/sidebar/Sidebar.tsx';
import { useReducedMotion } from '../lib/useReducedMotion.ts';
import { TopLinks } from './TopLinks.tsx';
import { useArtistLink } from './useArtistLink.ts';
import { useJourney } from './useJourney.ts';

const GlobeView = lazy(() => import('../features/globe/GlobeView.tsx'));
/** The forms open in the sidebar. */
const forms: Partial<Record<string, 'sign-in' | 'register'>> = {
  '/sign-in': 'sign-in',
  '/register': 'register',
};
const formLabels = { 'sign-in': 'Sign in', register: 'Register' };
/** The sidebar of a form without an artist. */
const NEUTRAL = 'var(--color-stripe-1)';
const mapProblem: Problem = {
  text: 'The map could not be loaded. Check that the server is running.',
  offersFilters: false,
};

export function App() {
  const [player] = useState(() => createPlayer(new Audio(), refreshPreview));
  // The music stops when the app is left for the administration.
  useEffect(() => () => player.stop(), [player]);
  const reducedMotion = useReducedMotion();
  const journeys = useDiscovery(player, reducedMotion);
  const { state, close } = journeys;
  const map = useQuery({ queryKey: ['map'], queryFn: ({ signal }) => getMap(signal) });
  const [filters, setFilters] = useState<ActiveFilters>({});
  const {
    phase: menuPhase,
    button: filterButton,
    buttonWidth,
    open: openMenu,
    close: closeMenu,
  } = useMenu(reducedMotion);

  const { phase, discovery, country } = state;
  const artist = discovery?.artist ?? null;

  const location = useLocation();
  const navigate = useNavigate();
  const user = useUser();
  const form = forms[location.pathname];
  const isProfile = location.pathname.startsWith('/profile');
  useArtistLink({
    shown: artist?.id ?? null,
    isCovered: form !== undefined || isProfile,
    open: journeys.openLink,
    close,
  });
  /** From a form or the profile back to the globe. */
  const uncover = () => {
    if (form || isProfile) void navigate(artist ? `/artist/${artist.id}` : '/');
  };
  const showCountry = (chosen: MapCountry) => {
    uncover();
    journeys.openCountry(chosen);
  };
  /** A journey happens on the globe, so what covers it is closed. */
  const travel = (start: () => Promise<unknown>) => {
    uncover();
    void start();
  };

  // After signing in, or when a user opens the address of a form.
  const queryClient = useQueryClient();
  const followSignIn = useEffectEvent(() => {
    const { save, next } = readSignInState(location.state);
    // The heart shows whether it worked.
    if (save) saveToFavourites(queryClient, save.id).catch(() => undefined);
    void navigate(next ?? (artist ? `/artist/${artist.id}` : '/'), { replace: true });
  });
  const isSignedInAtForm = Boolean(user && form);
  useEffect(() => {
    if (isSignedInAtForm) followSignIn();
  }, [isSignedInAtForm]);

  // Guests listen without stamps and badges.
  const via = useEffectEvent(() => state.via);
  const isSignedIn = Boolean(user);
  useEffect(() => {
    if (!isSignedIn) return;
    return recordListens(player, {
      via: () => via(),
      onComplete: ({ badges }) => announceBadges(queryClient, badges),
    });
  }, [player, isSignedIn, queryClient]);

  const place = phase === 'travelling' ? null : (country ?? discovery?.country ?? null);
  const isOpen = place !== null || form !== undefined;
  const journey = useJourney(state);
  // The globe goes aside with the first sidebar and stays there until it is closed.
  const [isAside, setIsAside] = useState(false);
  if (isOpen !== isAside && phase !== 'travelling') setIsAside(isOpen);
  const sidebarLabel = form
    ? formLabels[form]
    : country
      ? `Country: ${country.name}`
      : 'Artist';
  const problem = state.problem ?? (map.isError ? mapProblem : null);

  // A click during a journey only skips it, even if there is a country below the pointer.
  const isSkipping = useRef(false);
  const removeFilter = (name: FilterName) => {
    setFilters(without(filters, name));
    filterButton.current?.focus();
  };

  return (
    <main
      className="fixed inset-0 overflow-hidden"
      onPointerDownCapture={() => {
        isSkipping.current = phase === 'travelling';
      }}
    >
      <ErrorBoundary>
        <Suspense>
          <GlobeView
            countries={map.data?.countries ?? []}
            journey={journey}
            skipped={state.skipped}
            turning={!isProfile && (phase === 'requesting' || (phase === 'idle' && !country))}
            sidebarWidth={isAside ? OPEN_WIDTH : 0}
            reducedMotion={reducedMotion}
            onCountryClick={(clicked) => {
              if (!isSkipping.current) showCountry(clicked);
            }}
          />
        </Suspense>
      </ErrorBoundary>

      {isProfile && (
        <ProfilePage
          user={user}
          left={isAside ? OPEN_WIDTH : CLOSED_WIDTH}
          onClose={uncover}
          onOpenArtist={(id) => travel(() => journeys.openArtist(id, 'collection'))}
        />
      )}

      <Sidebar
        color={place?.region.color ?? (form ? NEUTRAL : null)}
        label={sidebarLabel}
        onClose={() => {
          close();
          if (form) void navigate('/');
        }}
      >
        {form && (
          <AccountView
            key={form}
            kind={form}
            artist={place ? artist : null}
            player={player}
            onBack={uncover}
          />
        )}
        {place && !form && country && (
          <CountryView
            key={country.code}
            country={country}
            artist={artist}
            player={player}
            onBack={journeys.closeCountry}
            onDiscover={() => travel(() => journeys.discover({ country: country.code }))}
            onOpenArtist={(id) => travel(() => journeys.openArtist(id, 'country'))}
          />
        )}
        {place && !form && !country && discovery && (
          <ArtistView
            key={discovery.artist.id}
            discovery={discovery}
            player={player}
            user={user ?? null}
            onFindSimilar={() => travel(() => journeys.findSimilar(discovery.artist.id))}
          />
        )}
      </Sidebar>

      {!form && !isProfile && user !== undefined && <TopLinks user={user} />}

      <div
        className="absolute right-5 bottom-5 flex flex-col items-end gap-3"
        hidden={isProfile}
      >
        <div role="alert" className="max-w-80">
          {problem && menuPhase === 'closed' && (
            <p className="border border-text bg-bg px-3 py-2 text-small">
              {problem.text}
              {problem.offersFilters && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="cursor-pointer underline hover:no-underline"
                    onClick={openMenu}
                  >
                    Open filters
                  </button>
                </>
              )}
            </p>
          )}
        </div>
        {menuPhase === 'closed' && <FilterTags active={filters} onRemove={removeFilter} />}
        <div className="flex gap-2 whitespace-nowrap" inert={menuPhase !== 'closed'}>
          <Button
            face="var(--color-text)"
            ink="var(--color-bg)"
            className="min-h-11 px-4 py-2 font-semibold"
            onClick={() => travel(() => journeys.discover(toFilters(filters)))}
          >
            Wander to a new sound
          </Button>
          <Button
            ref={filterButton}
            face="var(--color-bg)"
            ink="var(--color-text)"
            className={`flex min-h-11 items-center gap-2 border-text! px-3 py-2 font-semibold ${menuPhase === 'closed' ? '' : 'invisible'}`}
            onClick={openMenu}
          >
            <IconAdjustmentsHorizontal size={20} aria-hidden />
            Filters
          </Button>
        </div>
      </div>

      {menuPhase !== 'closed' && !isProfile && (
        <FilterMenu
          active={filters}
          onChange={setFilters}
          isClosing={menuPhase === 'closing'}
          buttonWidth={buttonWidth}
          onClose={closeMenu}
          onShowCountry={(code) => {
            const chosen = map.data?.countries.find((item) => item.code === code);
            if (chosen) showCountry(chosen);
            closeMenu();
          }}
        />
      )}

      <BadgeNotice reducedMotion={reducedMotion} />

      <p aria-live="polite" className="sr-only">
        {place && `${place.name}, ${place.region.name}. ${country ? '' : `${artist!.name}.`}`}
      </p>
    </main>
  );
}
