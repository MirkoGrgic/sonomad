import type { MapCountry } from '@sonomad/shared';

/** The same values as in `tokens.css`. The globe is drawn with WebGL and cannot read them there. */
export const palette = {
  background: '#17343a',
  sea: '#24505a',
  text: '#f1f6f4',
  neutral: '#5c7d80',
};

/** How much of the region colour stays when another country is selected. */
const MUTED = 0.6;

export function colorOf(country: MapCountry | undefined, selected: string | undefined): string {
  if (country && country.code === selected) return country.region.color;
  const color = country && country.artistCount > 0 ? country.region.color : palette.neutral;
  return selected === undefined ? color : mix(palette.sea, color);
}

function mix(base: string, color: string): string {
  const channels = [1, 3, 5].map((start) => {
    const [from, to] = [base, color].map((hex) => parseInt(hex.slice(start, start + 2), 16));
    return Math.round(from! + (to! - from!) * MUTED);
  });
  return `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}
