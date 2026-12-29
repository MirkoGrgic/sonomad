import { IconArrowLeft } from '@tabler/icons-react';
import type { Player } from '../player/createPlayer.ts';
import { PlayerControls } from '../player/PlayerControls.tsx';

interface CoveredArtistProps {
  name: string;
  player: Player;
  onBack: () => void;
}

/** The top of a view that covers an artist. The player stays in reach while a track is loaded. */
export function CoveredArtist({ name, player, onBack }: CoveredArtistProps) {
  return (
    <div className="mb-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-2 flex min-h-11 cursor-pointer items-center gap-2 text-left underline underline-offset-4 hover:no-underline"
      >
        <IconArrowLeft size={20} className="shrink-0" aria-hidden />
        <span className="min-w-0 wrap-anywhere">Back to {name}</span>
      </button>
      <PlayerControls player={player} />
    </div>
  );
}
