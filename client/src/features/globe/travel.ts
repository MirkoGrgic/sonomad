export interface View {
  lat: number;
  lng: number;
  /** Height above the ground, in radii of the globe. */
  altitude: number;
}

/** Milliseconds from the press of the button. */
export const TURN_END = 2200;
export const ZOOM_START = 1600;
export const ZOOM_END = 2800;

const RADIANS = Math.PI / 180;

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const progress = (now: number, start: number, end: number) =>
  ease(Math.min(1, Math.max(0, (now - start) / (end - start))));

/** The camera at a moment of the journey. `startedAt` is later than 0 if the server was slow. */
export function viewAt(from: View, to: View, startedAt: number, now: number): View {
  const turned = progress(now, startedAt, TURN_END);
  const zoomed = progress(now, ZOOM_START, ZOOM_END);
  return {
    ...alongGreatCircle(from, to, turned),
    altitude: from.altitude + (to.altitude - from.altitude) * zoomed,
  };
}

/** The camera on its way to a place that is shown without the sequence. `t` goes from 0 to 1. */
export function directViewAt(from: View, to: View, t: number): View {
  const moved = ease(Math.min(1, t));
  return {
    ...alongGreatCircle(from, to, moved),
    altitude: from.altitude + (to.altitude - from.altitude) * moved,
  };
}

/** The shortest way between two places. */
function alongGreatCircle(from: View, to: View, t: number): { lat: number; lng: number } {
  const a = toVector(from);
  const b = toVector(to);
  const angle = Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  // Opposite places have no single shortest way, and close ones need no turn.
  if (t >= 1 || Math.sin(angle) < 1e-6) return t < 0.5 ? from : { lat: to.lat, lng: to.lng };
  const partA = Math.sin((1 - t) * angle) / Math.sin(angle);
  const partB = Math.sin(t * angle) / Math.sin(angle);
  const [x, y, z] = [0, 1, 2].map((i) => a[i]! * partA + b[i]! * partB) as [number, number, number];
  return { lat: Math.atan2(z, Math.hypot(x, y)) / RADIANS, lng: Math.atan2(y, x) / RADIANS };
}

function toVector({ lat, lng }: View): [number, number, number] {
  const [phi, lambda] = [lat * RADIANS, lng * RADIANS];
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
}

/** The height from which the globe takes the given share of the smaller side of the screen. */
export function altitudeFor(share: number, width: number, height: number, fov: number): number {
  const half = Math.tan((fov / 2) * RADIANS) * share * Math.min(1, width / height);
  return 1 / Math.sin(Math.atan(half)) - 1;
}
