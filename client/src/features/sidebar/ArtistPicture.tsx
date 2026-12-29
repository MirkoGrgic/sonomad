import type { Discovery } from '@sonomad/shared';
import { type ReactNode, useState, useSyncExternalStore } from 'react';
import type { Player } from '../player/createPlayer.ts';

interface ArtistPictureProps {
  artist: Discovery['artist'];
  player: Player;
  /** Buttons in the bottom right corner of the picture. */
  children: ReactNode;
}

/** A picture of the artist, otherwise the cover of the current track, otherwise nothing. */
export function ArtistPicture({ artist, player, children }: ArtistPictureProps) {
  const cover = useSyncExternalStore(player.subscribe, () => player.getState().track?.coverUrl);
  const [failed, setFailed] = useState<string[]>([]);
  const { picture } = artist;
  const url = [picture?.url, cover].find((item) => item && !failed.includes(item));
  if (!url) return <div className="relative mb-4 flex justify-end">{children}</div>;
  const isPortrait = url === picture?.url;

  return (
    <figure className="mb-4">
      <div className="relative">
        <img
          src={url}
          alt={isPortrait ? artist.name : 'Cover of the current track'}
          onError={() => setFailed((urls) => [...urls, url])}
          className="aspect-5/3 w-full bg-(--shade-2) object-cover"
        />
        <div className="absolute right-0 bottom-0 left-0 flex justify-end">{children}</div>
      </div>
      {isPortrait && picture.pageUrl && (
        <figcaption className="mt-1 text-legal">
          <a
            href={picture.pageUrl}
            target="_blank"
            rel="noreferrer"
            className="underline hover:no-underline"
          >
            {['Photo', picture.credit && `by ${picture.credit}`].filter(Boolean).join(' ')}
          </a>
          {picture.license && `, ${picture.license}`}
        </figcaption>
      )}
    </figure>
  );
}
