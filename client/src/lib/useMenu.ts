import { useCallback, useEffect, useRef, useState } from 'react';

/** The time in which the button turns into the menu. */
const TRANSITION_MS = 250;

/** A menu that a button turns into. It stays on the screen while it turns back. */
export function useMenu(reducedMotion: boolean) {
  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  const [buttonWidth, setButtonWidth] = useState(0);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (phase !== 'closing') return;
    const timer = setTimeout(() => setPhase('closed'), reducedMotion ? 0 : TRANSITION_MS);
    return () => clearTimeout(timer);
  }, [phase, reducedMotion]);

  // The button takes the focus back from the menu, as soon as it is on the screen again.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (phase === 'closed' && wasOpen.current) button.current?.focus();
    wasOpen.current = phase !== 'closed';
  }, [phase]);

  const open = useCallback(() => {
    setButtonWidth(button.current?.offsetWidth ?? 0);
    setPhase('open');
  }, []);
  const close = useCallback(() => setPhase((now) => (now === 'open' ? 'closing' : now)), []);
  return { phase, button, buttonWidth, open, close };
}
