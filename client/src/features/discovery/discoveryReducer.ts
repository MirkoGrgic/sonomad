import type { Discovery, ListenStart, MapCountry } from '@sonomad/shared';

/**
 * - `idle`: the start view
 * - `requesting`: waiting for the server
 * - `travelling`: the globe turns to the country
 * - `revealed`: the sidebar is open. Whether music plays is known to the player.
 *
 * The panel of a country can be open in every phase except `travelling`.
 */
export type DiscoveryPhase = 'idle' | 'requesting' | 'travelling' | 'revealed';

export interface Problem {
  text: string;
  /** True if other filters would help. */
  offersFilters: boolean;
}

export interface DiscoveryState {
  phase: DiscoveryPhase;
  /** The artist of the journey or of the open sidebar. */
  discovery: Discovery | null;
  /** How the visitor came to the artist. */
  via: ListenStart['via'];
  /** Time of the press that led to the artist, on the clock of `performance.now()`. */
  pressedAt: number;
  skipped: boolean;
  /** The country whose panel covers the artist. */
  country: MapCountry | null;
  /** True after a panel was opened or closed: the globe turns at once, without the sequence. */
  isDirect: boolean;
  /** What went wrong with the last press. */
  problem: Problem | null;
}

export type DiscoveryAction =
  | { type: 'request' }
  | { type: 'found'; discovery: Discovery; via: ListenStart['via']; pressedAt: number }
  | { type: 'reveal'; skipped: boolean }
  | { type: 'fail'; problem: Problem }
  | { type: 'openCountry'; country: MapCountry }
  | { type: 'closeCountry' }
  | { type: 'close' };

export const initialState: DiscoveryState = {
  phase: 'idle',
  discovery: null,
  via: 'random',
  pressedAt: 0,
  skipped: false,
  country: null,
  isDirect: false,
  problem: null,
};

export function discoveryReducer(state: DiscoveryState, action: DiscoveryAction): DiscoveryState {
  switch (action.type) {
    case 'request':
      return { ...state, phase: 'requesting', problem: null };
    case 'found':
      return {
        phase: 'travelling',
        discovery: action.discovery,
        via: action.via,
        pressedAt: action.pressedAt,
        skipped: false,
        country: null,
        isDirect: false,
        problem: null,
      };
    case 'reveal':
      return state.phase === 'travelling'
        ? { ...state, phase: 'revealed', skipped: action.skipped }
        : state;
    case 'fail':
      // The previous artist or country, if there is one, stays open.
      return { ...state, phase: restingPhase(state), problem: action.problem };
    case 'openCountry':
      return {
        ...state,
        phase: restingPhase(state),
        skipped: false,
        country: action.country,
        isDirect: true,
        problem: null,
      };
    case 'closeCountry':
      return { ...state, country: null, isDirect: true };
    case 'close':
      return initialState;
  }
}

const restingPhase = ({ discovery }: DiscoveryState) => (discovery ? 'revealed' : 'idle');
