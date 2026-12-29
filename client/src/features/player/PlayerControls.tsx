import { IconPlayerPause, IconPlayerPlay, IconVolume } from '@tabler/icons-react';
import { useSyncExternalStore } from 'react';
import { Button } from '../../components/Button.tsx';
import type { Player } from './createPlayer.ts';
import { SourceLink } from './SourceLink.tsx';

export function PlayerControls({ player }: { player: Player }) {
  const state = useSyncExternalStore(player.subscribe, player.getState);
  const { track, status, position, duration, volume } = state;
  if (!track) return null;
  const isPlaying = status === 'playing';
  const progress = duration > 0 ? Math.min(1, position / duration) : 0;

  return (
    <section aria-label="Player">
      <div className="flex gap-3">
        <Button
          face="var(--color-text-on-region)"
          ink="var(--region)"
          className="flex size-14 shrink-0 items-center justify-center"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          onClick={player.toggle}
        >
          {isPlaying ? <IconPlayerPause aria-hidden /> : <IconPlayerPlay aria-hidden />}
        </Button>
        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <p className="truncate font-semibold" title={track.title}>
            {track.title}
          </p>
          <div
            role="progressbar"
            aria-label="Progress of the preview"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(position)}
            className="h-1 overflow-hidden bg-(--shade-1)"
          >
            <div
              className="h-full origin-left bg-text-on-region transition-transform duration-250 ease-linear"
              style={{ transform: `scaleX(${progress})` }}
            />
          </div>
        </div>
      </div>
      {status === 'unavailable' && (
        <p role="status" className="mt-3">
          This preview is not available right now.
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-4">
        <SourceLink track={track} />
        <label className="flex shrink-0 items-center gap-2">
          <IconVolume size={20} aria-hidden />
          <span className="sr-only">Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(event) => player.setVolume(event.target.valueAsNumber)}
            className="volume w-24"
            style={{ '--value': `${volume * 100}%` } as React.CSSProperties}
          />
        </label>
      </div>
    </section>
  );
}
