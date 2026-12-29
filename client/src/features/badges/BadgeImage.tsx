import type { ArtworkKey, Metal } from '@sonomad/shared';

const files = import.meta.glob<string>('./artworks/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** Points on two circles in turn, starting at an angle. */
function polygon(points: number, outer: number, inner: number, start: number): string {
  const corners = Array.from({ length: points }, (_, index) => {
    const angle = start + (index / points) * 2 * Math.PI;
    const radius = index % 2 ? inner : outer;
    return `${(48 + radius * Math.cos(angle)).toFixed(1)} ${(48 + radius * Math.sin(angle)).toFixed(1)}`;
  });
  return `M${corners.join('L')}z`;
}

/** Every metal has its own edge, so that the colour is not the only difference. */
const plates: Record<Metal, { edge: string; color: string }> = {
  bronze: { edge: 'M3 48a45 45 0 1 0 90 0a45 45 0 1 0-90 0z', color: 'fill-bronze' },
  silver: { edge: polygon(8, 47, 47, Math.PI / 8), color: 'fill-silver' },
  gold: { edge: polygon(28, 47, 41, -Math.PI / 2), color: 'fill-gold' },
};

interface BadgeImageProps {
  artworkKey: ArtworkKey;
  metal: Metal;
  /** A badge that is not earned is only an outline. */
  isEarned?: boolean;
  /** For example `size-22`. */
  className: string;
}

/** The name and the metal stand beside the picture as text. */
export function BadgeImage({ artworkKey, metal, isEarned = true, className }: BadgeImageProps) {
  const { edge, color } = plates[metal];
  return (
    <span className={`relative block shrink-0 ${className}`} aria-hidden>
      <svg viewBox="0 0 96 96" className="absolute inset-0 size-full">
        <path
          d={edge}
          strokeWidth={2.5}
          className={isEarned ? color : 'fill-none stroke-stripe-1'}
        />
      </svg>
      <span
        className={`absolute inset-[19%] mask-contain mask-center mask-no-repeat mask-luminance ${isEarned ? 'bg-text-on-region' : 'bg-stripe-1'}`}
        style={{ maskImage: `url("${files[`./artworks/${artworkKey}.svg`]}")` }}
      />
    </span>
  );
}
