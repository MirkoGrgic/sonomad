import type { User } from '@sonomad/shared';
import { IconX } from '@tabler/icons-react';
import { Link, useLocation, useMatch } from 'react-router';
import { Button } from '../../components/Button.tsx';
import type { SignInState } from '../account/signInState.ts';
import { BadgesTab } from './BadgesTab.tsx';
import { CollectionPage } from './CollectionPage.tsx';
import { CollectionCovers } from './CollectionCovers.tsx';
import { PassportTab } from './PassportTab.tsx';
import { PersonalData } from './PersonalData.tsx';
import { ProfileTabs, useWantsTabs } from './ProfileTabs.tsx';

interface ProfilePageProps {
  /** Null for a guest, undefined until it is known. */
  user: User | null | undefined;
  /** The page starts beside the sidebar, which stays with its player. */
  left: number;
  onClose: () => void;
  onOpenArtist: (id: number) => void;
}

const signInState: SignInState = { next: '/profile' };

export function ProfilePage({ user, left, onClose, onOpenArtist }: ProfilePageProps) {
  const collectionId = Number(useMatch('/profile/collections/:id')?.params.id);
  const { pathname } = useLocation();
  const wantsTabs = useWantsTabs();
  return (
    <section
      aria-label="Profile"
      className="absolute inset-y-0 right-0 bg-bg"
      style={{ left }}
    >
      <Button
        face="var(--color-bg)"
        ink="var(--color-text)"
        className="absolute! top-1.5 right-3 z-1 flex size-11 items-center justify-center"
        aria-label="Close profile"
        autoFocus
        onClick={onClose}
      >
        <IconX aria-hidden />
      </Button>
      <div
        key={collectionId}
        className="absolute inset-x-0 top-14 bottom-0 overflow-y-auto px-5 pt-1 pb-8 [scrollbar-color:var(--color-text)_transparent] [scrollbar-width:thin]"
      >
        <div className="@container max-w-255">
          {user === null && (
            <p>
              <Link
                to="/sign-in"
                state={signInState}
                className="font-semibold underline underline-offset-4 hover:no-underline"
              >
                Sign in
              </Link>{' '}
              to see your profile.
            </p>
          )}
          {user && collectionId > 0 && (
            <div className="max-w-180">
              <CollectionPage
                id={collectionId}
                onOpenArtist={onOpenArtist}
                onOpenGlobe={onClose}
              />
            </div>
          )}
          {user && !(collectionId > 0) && (
            <>
              <div className="max-w-180">
                <PersonalData user={user} onSignedOut={onClose} />
              </div>
              <ProfileTabs />
              {/* The height is there before the badges are loaded, so the page can scroll to the tabs. */}
              <div className={`mt-6 ${wantsTabs ? 'min-h-dvh' : ''}`}>
                {pathname === '/profile/badges' ? (
                  <BadgesTab />
                ) : pathname === '/profile/collections' ? (
                  <CollectionCovers />
                ) : (
                  <PassportTab />
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
