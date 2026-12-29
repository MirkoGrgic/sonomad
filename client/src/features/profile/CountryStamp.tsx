import type { Stamp } from '@sonomad/shared';
import { formatDate } from '../../lib/text.ts';
import { nameLines, shapeOf } from './stampShapes.ts';

const DATE_HEIGHT = 16;
/** The height of the capital letters, as a part of the size. */
const CAPITALS = 0.72;

/** The app draws every stamp: shape and colour by region, with the name and the first visit. */
export function CountryStamp({ stamp }: { stamp: Stamp }) {
  const { outline, tilt, width, lift = 0 } = shapeOf(stamp.region.slug);
  const { size, lines } = nameLines(stamp.name, width);
  const date = formatDate(stamp.visitedAt);
  // The name and the date stand in the middle together. One line leaves room for a pointed top.
  const height = (lines.length - 1) * size + DATE_HEIGHT - CAPITALS * size;
  // Only the longest names of remote islands do not fit. Their text is smaller as a whole.
  const isLong = lines.length > (lift > 0 ? 2 : 3);
  const middle = isLong ? 50 : (lines.length === 1 ? 54 : 51) - lift * lines.length;
  const first = middle - height / 2;
  return (
    <svg
      viewBox="-6 -6 132 114"
      role="img"
      aria-label={`${stamp.name}, ${date}`}
      className="block w-full max-w-37.5 fill-text text-center"
      style={{ textAnchor: 'middle' }}
    >
      <g transform={`rotate(${tilt} 60 50)`}>
        <g fill="none" stroke={stamp.region.color}>
          <path d={outline} strokeWidth={3.5} />
          <path d={outline} strokeWidth={1.4} transform="translate(6 5) scale(.9)" />
        </g>
        <g transform={isLong ? 'translate(12 10) scale(.8)' : undefined}>
          <text className="font-display font-extrabold" fontSize={size}>
            {lines.map((line, index) => (
              <tspan key={index} x={60} y={first + index * size}>
                {line}
              </tspan>
            ))}
          </text>
          <text
            className="font-body font-semibold"
            fontSize={11}
            x={60}
            y={first + (lines.length - 1) * size + DATE_HEIGHT}
          >
            {date}
          </text>
        </g>
      </g>
    </svg>
  );
}
