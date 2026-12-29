import type { Track } from '@sonomad/shared';

/** Apple gives its badge only from its own address and does not allow changes to it. */
const APPLE_BADGE =
  'https://toolbox.marketingtools.apple.com/api/v2/badges/listen-on-apple-music/badge/en-us';

/** The link to the source of a track. The terms of the providers require it near the player. */
export function SourceLink({ track }: { track: Track }) {
  if (track.provider === 'deezer') {
    if (!track.storeUrl) return <span className="text-small">Preview from Deezer</span>;
    return (
      <a
        href={track.storeUrl}
        target="_blank"
        rel="noreferrer"
        className="text-small underline hover:no-underline"
      >
        Listen on Deezer
      </a>
    );
  }
  return (
    <div>
      {track.storeUrl && (
        <a href={track.storeUrl} target="_blank" rel="noreferrer" className="block">
          <img src={APPLE_BADGE} alt="Listen on Apple Music" className="h-8" />
        </a>
      )}
      <p className="mt-1 text-legal">Provided courtesy of iTunes</p>
    </div>
  );
}
