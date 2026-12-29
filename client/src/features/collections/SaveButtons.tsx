import type { User } from '@sonomad/shared';
import { IconHeart, IconHeartFilled, IconPlaylist } from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { ApiError, messageOf } from '../../api/request.ts';
import { Button } from '../../components/Button.tsx';
import { useMenu } from '../../lib/useMenu.ts';
import { useReducedMotion } from '../../lib/useReducedMotion.ts';
import type { SignInState } from '../account/signInState.ts';
import { CollectionMenu } from './CollectionMenu.tsx';
import { useCollections, useSaving } from './useCollections.ts';

interface SaveButtonsProps {
  artist: { id: number; name: string };
  /** Null for a guest, who is offered to sign in. */
  user: User | null;
}

/** The heart and the list of collections, in the corner of the picture. */
export function SaveButtons({ artist, user }: SaveButtonsProps) {
  const navigate = useNavigate();
  const list = useCollections(user !== null);
  const saving = useSaving();
  const { phase, button, open, close } = useMenu(useReducedMotion());

  const collections = list.data?.collections ?? [];
  const favourites = collections.find((collection) => collection.isFavourites);
  const isFavourite = user !== null && (favourites?.artistIds.includes(artist.id) ?? false);
  const offerSignIn = () => {
    const state: SignInState = { save: { id: artist.id, name: artist.name } };
    void navigate('/sign-in', { state });
  };
  const save = (collectionId: number, isSaved: boolean) =>
    saving.mutate(
      { collectionId, artistId: artist.id, isSaved },
      {
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') offerSignIn();
        },
      },
    );

  const problem = saving.error ?? list.error;
  const colors = { face: 'var(--region)', ink: 'var(--color-text-on-region)' };
  return (
    <>
      <Button
        {...colors}
        className="flex size-11 items-center justify-center"
        aria-label="Favourite"
        aria-pressed={isFavourite}
        title={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
        onClick={() => {
          if (!user) offerSignIn();
          else if (favourites) save(favourites.id, !isFavourite);
          else void list.refetch();
        }}
      >
        <IconHeart aria-hidden />
        <IconHeartFilled
          className={`heart-fill absolute ${isFavourite ? 'is-full' : ''}`}
          aria-hidden
        />
      </Button>
      <Button
        ref={button}
        {...(phase === 'closed' ? colors : { face: colors.ink, ink: colors.face })}
        className="flex size-11 items-center justify-center"
        aria-label="Collections"
        aria-expanded={phase === 'open'}
        title="Collections"
        onClick={() => {
          if (!user) offerSignIn();
          else if (phase === 'closed') open();
          else close();
        }}
      >
        <IconPlaylist aria-hidden />
      </Button>
      {user && phase !== 'closed' && (
        <CollectionMenu
          artistId={artist.id}
          collections={collections}
          isClosing={phase === 'closing'}
          onSave={save}
          onClose={close}
        />
      )}
      {user && problem && (
        <p
          role="alert"
          className="absolute inset-x-0 bottom-full border border-text bg-bg px-2 py-1 text-small text-text"
        >
          {messageOf(problem)}
        </p>
      )}
    </>
  );
}
