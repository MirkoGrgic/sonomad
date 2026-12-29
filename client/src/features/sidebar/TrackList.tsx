import type { Track } from '@sonomad/shared';
import { IconVolume } from '@tabler/icons-react';
import { useSyncExternalStore } from 'react';
import type { Player } from '../player/createPlayer.ts';

export function TrackList({ tracks, player }: { tracks: Track[]; player: Player }) {
  const current = useSyncExternalStore(player.subscribe, () => player.getState().track?.id);
  return (
    <ol aria-label="Tracks">
      {tracks.map((track) => {
        const isCurrent = track.id === current;
        return (
          <li key={track.id}>
            <button
              type="button"
              aria-current={isCurrent}
              onClick={() => player.playTrack(track)}
              className={`flex min-h-11 w-full cursor-pointer items-center gap-2 py-1 text-left underline-offset-4 hover:underline ${isCurrent ? 'font-semibold' : ''}`}
            >
              <span className="w-5 shrink-0">{isCurrent && <IconVolume size={20} aria-hidden />}</span>
              <span className="min-w-0 wrap-anywhere">{track.title}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
