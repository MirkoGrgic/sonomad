import type { Badge } from '@sonomad/shared';
import { useEffect, useEffectEvent, useState } from 'react';
import { Link } from 'react-router';
import type { ProfileLinkState } from '../profile/ProfileTabs.tsx';
import { BadgeImage } from './BadgeImage.tsx';
import { describeSuccess, useNewBadges } from './newBadges.ts';

const VISIBLE_MS = 8000;
/** The same as in `tokens.css`. */
const CLOSING_MS = 400;

const linkState: ProfileLinkState = { showTabs: true };

/** Tells about new badges, one after another. The music keeps playing. */
export function BadgeNotice({ reducedMotion }: { reducedMotion: boolean }) {
  const { waiting, dismissFirst, dismissAll } = useNewBadges();
  const badge = waiting[0];
  return (
    <div role="status" className="absolute top-18 right-5 z-20 w-75 max-w-[calc(100vw-2.5rem)]">
      {badge && (
        <Notice
          key={badge.id}
          badge={badge}
          closingMs={reducedMotion ? 0 : CLOSING_MS}
          onGone={dismissFirst}
          onOpen={dismissAll}
        />
      )}
    </div>
  );
}

interface NoticeProps {
  badge: Badge;
  closingMs: number;
  onGone: () => void;
  onOpen: () => void;
}

function Notice({ badge, closingMs, onGone, onOpen }: NoticeProps) {
  const [hasPointer, setHasPointer] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const isHeld = hasPointer || hasFocus;
  const gone = useEffectEvent(onGone);

  useEffect(() => {
    if (isHeld) return;
    const timer = isClosing
      ? setTimeout(() => gone(), closingMs)
      : setTimeout(() => setIsClosing(true), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [isHeld, isClosing, closingMs]);

  return (
    <div
      className={`badge-notice flex items-center gap-3.5 border-2 border-text bg-bg py-3 pr-4 pl-3 ${isClosing ? 'is-closed' : ''}`}
      onPointerEnter={() => {
        setHasPointer(true);
        setIsClosing(false);
      }}
      onPointerLeave={() => setHasPointer(false)}
      onFocus={() => {
        setHasFocus(true);
        setIsClosing(false);
      }}
      onBlur={() => setHasFocus(false)}
    >
      <BadgeImage {...badge} className="size-16" />
      <div className="min-w-0">
        <p className="font-display text-large leading-none font-extrabold wrap-anywhere">
          <span className="sr-only">New badge: </span>
          {badge.title}
        </p>
        <p className="mt-1">{describeSuccess(badge)}</p>
        <Link
          to="/profile/badges"
          state={linkState}
          onClick={onOpen}
          className="font-semibold underline underline-offset-4 hover:no-underline"
        >
          Show badges
        </Link>
      </div>
    </div>
  );
}
