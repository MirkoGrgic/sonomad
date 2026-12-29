import type { Track } from '@sonomad/shared';

/**
 * - `waiting`: a track is chosen and has not started yet
 * - `paused`: also when the browser did not allow the sound
 * - `unavailable`: none of the tried previews works
 */
export type PlayerStatus =
  'empty' | 'waiting' | 'playing' | 'paused' | 'ended' | 'unavailable';

export interface PlayerState {
  track: Track | null;
  status: PlayerStatus;
  /** Seconds. */
  position: number;
  duration: number;
  /** From 0 to 1. */
  volume: number;
}

/** The part of `HTMLAudioElement` that is used. Tests replace it. */
export type AudioElement = Pick<
  HTMLAudioElement,
  'src' | 'volume' | 'currentTime' | 'duration' | 'play' | 'pause' | 'addEventListener'
>;

export interface Player {
  subscribe: (listener: () => void) => () => void;
  getState: () => PlayerState;
  /** Allows sound later. Call it inside a click. */
  unlock: () => void;
  /** Prepares the first track without playing it. */
  load: (tracks: Track[]) => void;
  /** Starts the prepared track. */
  play: (fadeMs?: number) => void;
  playTrack: (track: Track) => void;
  /** The play and pause button. */
  toggle: () => void;
  setVolume: (volume: number) => void;
  /** Keeps the track. */
  pause: () => void;
  /** Removes the track. */
  stop: () => void;
}

const MAX_TRACKS_TRIED = 3;
/** Shorter than the time after which Deezer URLs expire. */
const URL_LIFETIME_MS = 10 * 60 * 1000;
const VOLUME_KEY = 'sonomad.volume';
const FADE_STEP_MS = 40;
/** An empty WAV file. Playing it inside a click allows sound later. */
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

/** One player for the whole app. `refresh` returns a new URL of a track. */
export function createPlayer(
  audio: AudioElement,
  refresh: (trackId: number) => Promise<string>,
): Player {
  let state: PlayerState = {
    track: null,
    status: 'empty',
    position: 0,
    duration: 0,
    volume: readVolume(),
  };
  const listeners = new Set<() => void>();
  let tracks: Track[] = [];
  let tried = 0;
  /** True after the current track got a second URL. */
  let refreshed = false;
  let wantsToPlay = false;
  /** The URL whose events count, and when it was set. */
  let source: { url: string; at: number; resumeAt: number } | null = null;
  /** Changes with every new track, so that late answers are ignored. */
  let run = 0;
  let unlocked = false;
  let fade: ReturnType<typeof setInterval> | undefined;

  function update(change: Partial<PlayerState>) {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  function start() {
    wantsToPlay = true;
    if (!source) return;
    audio.play().catch((error: unknown) => {
      // Other failures arrive as an `error` event.
      if (!(error instanceof DOMException) || error.name !== 'NotAllowedError') return;
      wantsToPlay = false;
      update({ status: 'paused' });
    });
  }

  function setSource(url: string, resumeAt = 0) {
    source = { url, at: Date.now(), resumeAt };
    audio.src = url;
    if (wantsToPlay) start();
  }

  function requestSource(track: Track, resumeAt = 0) {
    const current = run;
    source = null;
    refresh(track.id).then(
      (url) => {
        if (current === run) setSource(url, resumeAt);
      },
      () => {
        if (current === run) next();
      },
    );
  }

  function open(track: Track) {
    run += 1;
    source = null;
    refreshed = track.previewUrl === null;
    audio.pause();
    update({ track, status: 'waiting', position: 0, duration: 0 });
    if (track.previewUrl === null) requestSource(track);
    else setSource(track.previewUrl);
  }

  /** The next track of the artist, or silence after three failures. */
  function next() {
    tried += 1;
    const index = tracks.findIndex((track) => track.id === state.track?.id);
    const track = tracks[(index + 1) % tracks.length];
    if (track && tried < Math.min(MAX_TRACKS_TRIED, tracks.length)) {
      open(track);
      return;
    }
    wantsToPlay = false;
    source = null;
    // The first track stays on the screen, with its link.
    update({ track: tracks[0] ?? null, status: 'unavailable' });
  }

  function setAudioVolume(volume: number) {
    clearInterval(fade);
    audio.volume = volume;
  }

  function on(event: string, handle: () => void) {
    audio.addEventListener(event, () => {
      if (source) handle();
    });
  }
  on('playing', () => update({ status: 'playing' }));
  on('pause', () => {
    // Also the keys of the keyboard and headphones can pause.
    if (state.status !== 'playing') return;
    wantsToPlay = false;
    update({ status: 'paused' });
  });
  on('ended', () => {
    wantsToPlay = false;
    update({ status: 'ended', position: state.duration });
  });
  on('timeupdate', () => update({ position: audio.currentTime }));
  on('loadedmetadata', () => {
    if (source!.resumeAt > 0) audio.currentTime = source!.resumeAt;
    update({ duration: Number.isFinite(audio.duration) ? audio.duration : 0 });
  });
  on('error', () => {
    if (refreshed || !state.track) {
      next();
      return;
    }
    refreshed = true;
    requestSource(state.track, state.position);
  });

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getState: () => state,

    unlock() {
      if (unlocked) return;
      unlocked = true;
      audio.src = SILENCE;
      audio.play().catch(() => {});
    },

    load(list: Track[]) {
      tracks = list;
      tried = 0;
      wantsToPlay = false;
      if (list[0]) open(list[0]);
    },

    playTrack(track: Track) {
      tried = 0;
      wantsToPlay = true;
      setAudioVolume(state.volume);
      open(track);
    },

    play(fadeMs = 0) {
      setAudioVolume(fadeMs > 0 ? 0 : state.volume);
      start();
      if (fadeMs === 0) return;
      let begin: number | undefined;
      fade = setInterval(() => {
        if (state.status !== 'playing') return;
        begin ??= Date.now();
        const part = Math.min(1, (Date.now() - begin) / fadeMs);
        audio.volume = state.volume * part;
        if (part === 1) clearInterval(fade);
      }, FADE_STEP_MS);
    },

    toggle() {
      const { track, status, position } = state;
      if (!track) return;
      if (status === 'playing') {
        audio.pause();
        return;
      }
      setAudioVolume(state.volume);
      if (status === 'unavailable') {
        tried = 0;
        wantsToPlay = true;
        open(track);
        return;
      }
      const isOld = source !== null && Date.now() - source.at > URL_LIFETIME_MS;
      if (isOld && track.previewUrl === null) {
        wantsToPlay = true;
        requestSource(track, status === 'ended' ? 0 : position);
        return;
      }
      start();
    },

    setVolume(volume: number) {
      setAudioVolume(volume);
      localStorage.setItem(VOLUME_KEY, String(volume));
      update({ volume });
    },

    pause() {
      wantsToPlay = false;
      clearInterval(fade);
      audio.pause();
    },

    stop() {
      run += 1;
      wantsToPlay = false;
      source = null;
      tracks = [];
      clearInterval(fade);
      audio.pause();
      update({ track: null, status: 'empty', position: 0, duration: 0 });
    },
  };
}

function readVolume(): number {
  const stored = Number(localStorage.getItem(VOLUME_KEY) ?? 1);
  return stored >= 0 && stored <= 1 ? stored : 1;
}
