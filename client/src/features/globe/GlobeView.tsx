import type { MapCountry } from '@sonomad/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import { AmbientLight, MeshBasicMaterial } from 'three';
import { useWindowSize } from '../../lib/useWindowSize.ts';
import { colorOf, palette } from './countryStyles.ts';
import { type CountryShape, radiusOf, shapes } from './shapes.ts';
import { altitudeFor, directViewAt, type View, viewAt, ZOOM_END } from './travel.ts';

const FIELD_OF_VIEW = 50;
const START: View = { lat: 18, lng: 25, altitude: 1.5 };
/** Share of the smaller side of the screen, from the approved sketch. */
const START_SHARE = 0.95;
const SHIFT_MS = 600;
const DIRECT_MS = 1200;
const noColor = () => '';

/** A journey to a country. A new object starts a new journey. */
export interface Journey {
  country: Pick<MapCountry, 'code' | 'latitude' | 'longitude'>;
  /** Time of the press on the clock of `performance.now()`, or null to go there at once. */
  pressedAt: number | null;
}

export interface GlobeViewProps {
  countries: MapCountry[];
  journey: Journey | null;
  /** True if the user skipped the journey, so the camera goes to its end at once. */
  skipped: boolean;
  /** True while the globe turns by itself, unless the user has touched it. */
  turning: boolean;
  /** Width of the sidebar. The globe is in the middle of the space that is left. */
  sidebarWidth: number;
  reducedMotion: boolean;
  onCountryClick: (country: MapCountry) => void;
}

export default function GlobeView(props: GlobeViewProps) {
  const { countries, journey, skipped, turning, sidebarWidth, reducedMotion, onCountryClick } = props;
  const globe = useRef<GlobeMethods>(undefined);
  const container = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const isPlaced = useRef(false);
  const [hovered, setHovered] = useState<string>();
  const { width, height } = useWindowSize();

  const byCode = useMemo(() => new Map(countries.map((item) => [item.code, item])), [countries]);
  /** Countries that have no shape in the map file. */
  const points = useMemo(() => {
    const drawn = new Set(shapes.map((shape) => shape.id));
    return countries.filter((country) => !drawn.has(country.code));
  }, [countries]);
  const sea = useMemo(() => new MeshBasicMaterial({ color: palette.sea }), []);

  const selected = journey?.country.code;
  const countryOf = (shape: object) => byCode.get(String((shape as CountryShape).id));
  const styles = useMemo(() => {
    const isSelected = (shape: object) =>
      selected !== undefined && (shape as CountryShape).id === selected;
    const color = (shape: object) =>
      colorOf(byCode.get(String((shape as CountryShape).id)), selected);
    return {
      color,
      stroke: (shape: object) => (isSelected(shape) ? palette.text : palette.background),
      // The outline of the selected country lies above those of its neighbours.
      altitude: (shape: object) => (isSelected(shape) ? 0.006 : 0.004),
      point: (point: object) => colorOf(point as MapCountry, selected),
    };
  }, [byCode, selected]);

  const startAltitude = altitudeFor(START_SHARE, width, height, FIELD_OF_VIEW);

  useEffect(() => {
    if (!globe.current) return;
    // Light of this strength from all sides shows the colours exactly as they are defined.
    globe.current.lights([new AmbientLight(0xffffff, Math.PI)]);
    const controls = globe.current.controls();
    controls.enablePan = false;
    controls.autoRotateSpeed = 0.4;
    const stop = () => {
      controls.autoRotate = false;
    };
    controls.addEventListener('start', stop);
    return () => controls.removeEventListener('start', stop);
  }, []);

  useEffect(() => {
    if (globe.current) {
      globe.current.controls().autoRotate = turning && !reducedMotion;
    }
  }, [turning, reducedMotion]);

  // The start view, also after the sidebar is closed.
  useEffect(() => {
    if (!globe.current || journey) return;
    const { lat, lng } = globe.current.pointOfView();
    const first = !isPlaced.current;
    isPlaced.current = true;
    const place = first ? START : { lat, lng };
    const duration = first || reducedMotion ? 0 : SHIFT_MS;
    return moveTo(globe.current, { ...place, altitude: startAltitude }, duration);
  }, [journey, startAltitude, reducedMotion]);

  // The journey itself.
  useEffect(() => {
    const current = globe.current;
    if (!current || !journey) return;
    const { code, latitude, longitude } = journey.country;
    const to: View = {
      lat: latitude,
      lng: longitude,
      altitude: Math.min(startAltitude, 0.85 + radiusOf(code) * 0.03),
    };
    if (skipped || reducedMotion) {
      current.pointOfView(to, 0);
      // A short fade replaces the journey for those who ask for less motion.
      if (reducedMotion) container.current?.animate({ opacity: [0, 1] }, 250);
      return;
    }
    const { pressedAt } = journey;
    if (pressedAt === null) return moveTo(current, to, DIRECT_MS);
    const from = current.pointOfView();
    const startedAt = performance.now() - pressedAt;
    let frame = requestAnimationFrame(function move() {
      const now = performance.now() - pressedAt;
      current.pointOfView(viewAt(from, to, startedAt, now), 0);
      if (now < ZOOM_END) frame = requestAnimationFrame(move);
    });
    return () => cancelAnimationFrame(frame);
    // A resize during the journey must not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journey, skipped, reducedMotion]);

  const shift = useTransition(sidebarWidth / 2, reducedMotion ? 0 : SHIFT_MS);

  return (
    <div
      ref={container}
      onPointerMove={(event) => {
        if (label.current) {
          label.current.style.transform = `translate(${event.clientX + 14}px, ${event.clientY + 14}px)`;
        }
      }}
      onPointerLeave={() => setHovered(undefined)}
    >
      <Globe
        ref={globe}
        width={width}
        height={height}
        globeOffset={[shift, 0]}
        animateIn={false}
        backgroundColor="rgba(0,0,0,0)"
        showAtmosphere={false}
        showPointerCursor={(type, item) =>
          type === 'point' || (type === 'polygon' && countryOf(item) !== undefined)
        }
        globeMaterial={sea}
        polygonsData={shapes}
        polygonCapColor={styles.color}
        // Without sides, half as much has to be drawn.
        polygonSideColor={noColor}
        polygonStrokeColor={styles.stroke}
        // Larger triangles would lie partly below the sea.
        polygonCapCurvatureResolution={3}
        polygonAltitude={styles.altitude}
        polygonsTransitionDuration={0}
        onPolygonHover={(shape) => setHovered(shape ? countryOf(shape)?.name : undefined)}
        onPolygonClick={(shape) => {
          const country = countryOf(shape);
          if (country) onCountryClick(country);
        }}
        pointsData={points}
        pointLat="latitude"
        pointLng="longitude"
        pointColor={styles.point}
        pointAltitude={0.006}
        pointRadius={0.4}
        pointsTransitionDuration={0}
        onPointClick={(point) => onCountryClick(point as MapCountry)}
        onPointHover={(point) => setHovered((point as MapCountry | null)?.name)}
      />
      <div
        ref={label}
        aria-hidden
        className={`pointer-events-none absolute top-0 left-0 border border-text bg-bg px-2 py-1 text-small ${hovered ? '' : 'invisible'}`}
      >
        {hovered}
      </div>
    </div>
  );
}

/** Moves the camera and returns a function that stops it. */
function moveTo(globe: GlobeMethods, to: View, duration: number): () => void {
  if (duration === 0) {
    globe.pointOfView(to, 0);
    return () => {};
  }
  const from = globe.pointOfView();
  const start = performance.now();
  let frame = requestAnimationFrame(function move() {
    const t = (performance.now() - start) / duration;
    globe.pointOfView(directViewAt(from, to, t), 0);
    if (t < 1) frame = requestAnimationFrame(move);
  });
  return () => cancelAnimationFrame(frame);
}

/** Moves a number to a new value over some time. */
function useTransition(target: number, duration: number): number {
  const [value, setValue] = useState(target);
  const latest = useRef(value);
  useEffect(() => {
    const from = latest.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function move() {
      const t = duration === 0 ? 1 : Math.min(1, (performance.now() - start) / duration);
      latest.current = from + (target - from) * (1 - (1 - t) ** 3);
      setValue(latest.current);
      if (t < 1) frame = requestAnimationFrame(move);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}
