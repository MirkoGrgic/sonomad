import { useEffect, useEffectEvent, useRef } from 'react';
import { useMatch, useNavigate } from 'react-router';

interface ArtistLinkOptions {
  /** The artist that is open or on the way. */
  shown: number | null;
  /** True while the address is that of a form or of the profile. The artist stays open below. */
  isCovered: boolean;
  /** Returns false if the artist cannot be shown. */
  open: (id: number) => Promise<boolean>;
  close: () => void;
}

/** Keeps the address `/artist/:id` and the open artist the same, in both directions. */
export function useArtistLink({ shown, isCovered, open, close }: ArtistLinkOptions): void {
  const match = useMatch('/artist/:id');
  const linked = match ? Number(match.params.id) : null;
  const navigate = useNavigate();
  const previous = useRef<number | null>(null);

  const go = useEffectEvent((id: number | null, replace: boolean) => {
    if (id !== linked) void navigate(id === null ? '/' : `/artist/${id}`, { replace });
  });

  const restore = useEffectEvent(() => go(shown, true));

  const follow = useEffectEvent(async () => {
    if (isCovered || linked === shown) return;
    if (linked === null) close();
    // The address of an artist that is not available must not stay.
    else if (!(await open(linked))) restore();
  });

  useEffect(() => {
    if (shown === previous.current) return;
    previous.current = shown;
    go(shown, false);
  }, [shown]);

  // A link, or the buttons "back" and "forward" of the browser.
  useEffect(() => {
    void follow();
  }, [linked, isCovered]);
}
