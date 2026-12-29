import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router';

/** For links that lead to the tabs, below the personal data. */
export interface ProfileLinkState {
  showTabs: true;
}

const tabs = [
  { to: '/profile', name: 'Passport' },
  { to: '/profile/badges', name: 'Badges' },
  { to: '/profile/collections', name: 'Collections' },
];

export function useWantsTabs(): boolean {
  const { state } = useLocation() as { state: unknown };
  return state !== null && typeof state === 'object' && 'showTabs' in state;
}

export function ProfileTabs() {
  const isWanted = useWantsTabs();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    if (isWanted) nav.current?.scrollIntoView();
  }, [isWanted]);
  return (
    <nav ref={nav} aria-label="Profile" className="mt-8 flex gap-1 border-b-2 border-text">
      {tabs.map(({ to, name }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            `flex min-h-11 items-center px-4.5 font-semibold underline-offset-4 -outline-offset-4! ${isActive ? 'bg-text text-bg' : 'hover:underline'}`
          }
        >
          {name}
        </NavLink>
      ))}
    </nav>
  );
}
