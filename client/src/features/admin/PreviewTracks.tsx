import type { AdminTrack } from '@sonomad/shared';
import { IconPlayerPause, IconPlayerPlay, IconX } from '@tabler/icons-react';
import { useSyncExternalStore } from 'react';
import { Button } from '../../components/Button.tsx';
import type { Player } from '../player/createPlayer.ts';
import { SourceLink } from '../player/SourceLink.tsx';
import { toPlayerTrack } from './playerIds.ts';

interface PreviewTracksProps {
  tracks: AdminTrack[];
  player: Player;
  onRemove?: (track: AdminTrack) => void;
}

/** Tracks that an administrator can listen to. The cover is the play button. */
export function PreviewTracks({ tracks, player, onRemove }: PreviewTracksProps) {
  const { track: current, status } = useSyncExternalStore(player.subscribe, player.getState);
  const items = tracks.map((track) => ({ track, playable: toPlayerTrack(track) }));
  const shown = items.find(({ playable }) => playable.id === current?.id) ?? items[0];
  if (!shown) return <p className="py-4">There are no tracks with a preview.</p>;

  return (
    <>
      <ol aria-label="Tracks">
        {items.map(({ track, playable }) => {
          const isCurrent = playable.id === current?.id;
          const isPlaying = isCurrent && (status === 'playing' || status === 'waiting');
          const Icon = isPlaying ? IconPlayerPause : IconPlayerPlay;
          return (
            <li key={track.externalId} className="flex items-center gap-2 border-t border-stripe-3">
              <button
                type="button"
                aria-label={`${isPlaying ? 'Pause' : 'Play'} ${track.title}`}
                onClick={() => (isCurrent ? player.toggle() : player.playTrack(playable))}
                className="group flex min-w-0 flex-1 cursor-pointer items-center gap-4 py-2 text-left"
              >
                <span className="relative size-12 shrink-0 bg-sea">
                  {track.coverUrl && (
                    <img src={track.coverUrl} alt="" loading="lazy" className="size-full object-cover" />
                  )}
                  <span
                    className={`absolute flex items-center justify-center bg-(--region) text-text-on-region ${isCurrent ? 'inset-0' : 'right-0 bottom-0 size-6'}`}
                  >
                    <Icon size={isCurrent ? 24 : 16} aria-hidden />
                  </span>
                </span>
                <span
                  className={`min-w-0 wrap-anywhere underline-offset-4 group-hover:underline ${isCurrent ? 'font-semibold' : ''}`}
                >
                  {track.title}
                </span>
              </button>
              {onRemove && (
                <Button
                  face="var(--color-bg)"
                  ink="var(--color-text)"
                  className="flex size-11 shrink-0 items-center justify-center"
                  aria-label={`Remove ${track.title}`}
                  onClick={() => onRemove(track)}
                >
                  <IconX size={20} aria-hidden />
                </Button>
              )}
            </li>
          );
        })}
      </ol>
      <div className="border-t border-stripe-3 pt-3">
        {status === 'unavailable' && (
          <p role="status" className="mb-2">
            This preview is not available right now.
          </p>
        )}
        <SourceLink track={shown.playable} />
      </div>
    </>
  );
}
