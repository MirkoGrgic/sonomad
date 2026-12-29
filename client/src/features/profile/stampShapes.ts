/** Points around the centre of a stamp, 60 and 50. */
function around(count: number, place: (angle: number, index: number) => [number, number]): string {
  const points = Array.from({ length: count }, (_, index) => {
    const [x, y] = place((index / count) * 2 * Math.PI, index);
    return `${(60 + x).toFixed(1)} ${(50 + y).toFixed(1)}`;
  });
  return `M${points.join('L')}z`;
}

interface StampShape {
  outline: string;
  /** Degrees, as if every stamp was pressed by hand. */
  tilt: number;
  /** The space for a line of the name, in the units of the outline. */
  width: number;
  /** How much higher the text stands for each of its lines, in a shape that is narrow below. */
  lift?: number;
}

/** The approved outlines of the 16 main regions, on a field of 120 by 100. */
const shapes: Record<string, StampShape> = {
  balkans: { outline: 'M8 8H112V66L60 100 8 66z', tilt: -6, width: 86 },
  nordics: { outline: 'M60 2L119 50 60 98 1 50z', tilt: 4, width: 74, lift: 3 },
  'western-europe': { outline: 'M8 12h104v76H8z', tilt: -2, width: 86 },
  'central-and-eastern-europe': {
    outline: 'M28 6H92L112 26V74L92 94H28L8 74V26z',
    tilt: 5,
    width: 86,
  },
  'middle-east-and-north-africa': {
    outline: 'M10 94V48C10 22 34 14 60 2 86 14 110 22 110 48V94z',
    tilt: 3,
    width: 82,
  },
  'west-africa': {
    outline: around(120, (angle) => {
      const radius = 45 + 3.5 * Math.cos(12 * angle);
      return [radius * Math.cos(angle) * 1.12, radius * Math.sin(angle)];
    }),
    tilt: -4,
    width: 78,
  },
  'central-africa': { outline: 'M30 6H90L116 50 90 94H30L4 50z', tilt: 2, width: 86 },
  'east-africa': {
    outline: around(80, (angle) => [54 * Math.cos(angle), 40 * Math.sin(angle)]),
    tilt: -3,
    width: 84,
  },
  'southern-africa': {
    outline:
      'M22 10H98A14 14 0 0 0 112 24V76A14 14 0 0 0 98 90H22A14 14 0 0 0 8 76V24A14 14 0 0 0 22 10z',
    tilt: 5,
    width: 86,
  },
  'central-asia-and-caucasus': {
    outline: around(16, (angle, index) => {
      const radius = index % 2 ? 43 : 50;
      return [radius * 1.1 * Math.cos(angle), radius * Math.sin(angle)];
    }),
    tilt: -5,
    width: 74,
  },
  'south-asia': { outline: 'M8 90V54A52 48 0 0 1 112 54V90z', tilt: 3, width: 82 },
  'east-asia': {
    outline: around(80, (angle) => [47 * Math.cos(angle), 47 * Math.sin(angle)]),
    tilt: -2,
    width: 72,
  },
  'southeast-asia': {
    outline: 'M8 14Q21 4 34 14T60 14 86 14 112 14V86Q99 96 86 86T60 86 34 86 8 86z',
    tilt: 4,
    width: 86,
  },
  'latin-america-and-caribbean': {
    outline: 'M4 14H116V43A7 7 0 0 0 116 57V86H4V57A7 7 0 0 0 4 43z',
    tilt: -3,
    width: 86,
  },
  'north-america': { outline: 'M4 14H92L116 50 92 86H4z', tilt: 2, width: 82 },
  oceania: {
    outline: 'M34 12H86A38 38 0 0 1 86 88H34A38 38 0 0 1 34 12z',
    tilt: -4,
    width: 88,
  },
};

export const stampSlugs = Object.keys(shapes);
export const shapeOf = (slug: string): StampShape => shapes[slug] ?? shapes['western-europe']!;

/** Sizes of the name for one, two, three and four lines. */
const sizes = [21, 17, 13.5, 11];
/** The width of an average character of the display font, as a part of its size. */
const CHARACTER = 0.43;

/** Breaks a name into as few lines as fit into the stamp. */
export function nameLines(name: string, width: number): { size: number; lines: string[] } {
  const longest = (lines: string[]) => Math.max(...lines.map((line) => line.length));
  for (const [index, size] of sizes.entries()) {
    const limit = width / (size * CHARACTER);
    const lines = breakInto(name.split(' '), index + 1);
    if (longest(lines) <= limit) return { size, lines };
  }
  const lines = breakInto(name.split(' '), sizes.length);
  return { size: Math.min(sizes.at(-1)!, width / (longest(lines) * CHARACTER)), lines };
}

/** At most `count` lines, so that the longest one is as short as possible. */
function breakInto(words: string[], count: number): string[] {
  if (count === 1 || words.length === 1) return [words.join(' ')];
  const options = words.slice(1).map((_, index) => [
    words.slice(0, index + 1).join(' '),
    ...breakInto(words.slice(index + 1), count - 1),
  ]);
  options.push([words.join(' ')]);
  const longest = (lines: string[]) => Math.max(...lines.map((line) => line.length));
  return options.reduce((best, lines) => (longest(lines) < longest(best) ? lines : best));
}
