import { IconX } from '@tabler/icons-react';
import type { CSSProperties, ReactNode } from 'react';
import { Button } from '../../components/Button.tsx';

export const SIDEBAR_WIDTH = 360;
/** The three thin stripes of the start view. */
export const CLOSED_WIDTH = 25;
/** The sidebar with its two stripes. */
export const OPEN_WIDTH = SIDEBAR_WIDTH + 16 + 7;

interface SidebarProps {
  /** Colour of the region, or null for the thin neutral stripes of the start view. */
  color: string | null;
  label: string;
  onClose: () => void;
  children: ReactNode;
}

/** Widths and places of the three stripes, closed and open, in pixels. */
const stripes = [
  { closed: [0, 12], open: [0, SIDEBAR_WIDTH], neutral: 'var(--color-stripe-1)', region: 'var(--region)' },
  { closed: [12, 8], open: [SIDEBAR_WIDTH, 16], neutral: 'var(--color-stripe-2)', region: 'var(--shade-1)' },
  { closed: [20, 5], open: [SIDEBAR_WIDTH + 16, 7], neutral: 'var(--color-stripe-3)', region: 'var(--shade-2)' },
] as const;

export function Sidebar({ color, label, onClose, children }: SidebarProps) {
  const isOpen = color !== null;
  return (
    <div
      className="region-colors pointer-events-none absolute inset-y-0 left-0 w-90"
      style={{ '--region': color ?? 'var(--color-stripe-1)' } as CSSProperties}
    >
      {stripes.map(({ closed, open, neutral, region }) => (
        <div
          key={neutral}
          className="absolute inset-y-0 left-0 origin-left transition-[transform,background-color] duration-600 ease-in-out"
          style={{
            width: open[1],
            backgroundColor: isOpen ? region : neutral,
            transform: isOpen
              ? `translateX(${open[0]}px)`
              : `translateX(${closed[0]}px) scaleX(${closed[1] / open[1]})`,
          }}
        />
      ))}
      <h1
        className={`absolute top-4 left-5 font-display text-large leading-none font-extrabold transition-[translate,color] duration-600 ease-in-out ${isOpen ? 'text-text-on-region' : 'translate-x-6'}`}
      >
        Sonomad
      </h1>
      {isOpen && (
        <aside
          aria-label={label}
          className="pointer-events-auto absolute inset-0 text-text-on-region transition-opacity delay-350 duration-250 starting:opacity-0"
        >
          <Button
            face="var(--region)"
            ink="var(--color-text-on-region)"
            className="absolute! top-1.5 right-3 z-1 flex size-11 items-center justify-center"
            aria-label="Close"
            onClick={onClose}
          >
            <IconX aria-hidden />
          </Button>
          <div
            key={label}
            className="absolute inset-x-0 top-14 bottom-0 overflow-y-auto px-5 pb-5 [scrollbar-color:var(--color-text-on-region)_transparent] [scrollbar-width:thin]"
          >
            {children}
          </div>
        </aside>
      )}
    </div>
  );
}
