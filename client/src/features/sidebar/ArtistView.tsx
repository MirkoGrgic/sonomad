import type { Discovery, User } from '@sonomad/shared';
import { IconRoute } from '@tabler/icons-react';
import { sentenceCase } from '../../lib/text.ts';
import { SaveButtons } from '../collections/SaveButtons.tsx';
import type { Player } from '../player/createPlayer.ts';
import { PlayerControls } from '../player/PlayerControls.tsx';
import { ArtistPicture } from './ArtistPicture.tsx';
import { CopyLink } from './CopyLink.tsx';
import { Description } from './Description.tsx';
import { TrackList } from './TrackList.tsx';

interface ArtistViewProps {
  discovery: Discovery;
  player: Player;
  /** Null for a guest. */
  user: User | null;
  onFindSimilar: () => void;
}

export function ArtistView({ discovery, player, user, onFindSimilar }: ArtistViewProps) {
  const { artist, country, tracks } = discovery;
  return (
    <>
      <ArtistPicture artist={artist} player={player}>
        <SaveButtons artist={artist} user={user} />
      </ArtistPicture>
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 font-display text-title leading-none font-extrabold wrap-anywhere">
          {artist.name}
        </h2>
        <CopyLink artistId={artist.id} />
      </div>
      <p className="mt-2 flex items-center gap-2 font-semibold">
        <span className={`fi fi-${country.code.toLowerCase()}`} aria-hidden />
        {country.name}
      </p>
      {artist.genre && <p className="mt-0.5">{sentenceCase(artist.genre)}</p>}
      {artist.description && <Description description={artist.description} />}
      <div className="mt-5">
        <PlayerControls player={player} />
      </div>
      <div className="mt-3">
        <TrackList tracks={tracks} player={player} />
      </div>
      <button
        type="button"
        onClick={onFindSimilar}
        className="mt-3 flex min-h-11 cursor-pointer items-center gap-2 font-semibold underline-offset-4 hover:underline"
      >
        <IconRoute size={20} aria-hidden />
        Find similar
      </button>
    </>
  );
}
