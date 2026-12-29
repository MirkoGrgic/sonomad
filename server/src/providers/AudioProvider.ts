export const providerNames = ['deezer', 'itunes'] as const;

export type ProviderName = (typeof providerNames)[number];

export const MAX_TRACKS = 10;

export interface ProviderTrack {
  externalId: string;
  title: string;
  coverUrl: string | null;
  storeUrl: string | null;
  /** Null when the URL expires and must be requested before every playback. */
  previewUrl: string | null;
}

export interface ProviderArtist {
  externalId: string;
  name: string;
  url: string | null;
  pictureUrl: string | null;
  /** Broad genre of the provider, if it gives one. */
  genre: string | null;
  /** Only tracks with a preview, at most 10. */
  tracks: ProviderTrack[];
}

/** What a search returns. Some providers send the tracks only with a second call. */
export type ProviderCandidate = Omit<ProviderArtist, 'tracks'> & { tracks?: ProviderTrack[] };

export interface AudioProvider {
  readonly name: ProviderName;
  /** Artists that do not exist are missing from the result. */
  lookupArtists(externalIds: string[]): Promise<Map<string, ProviderArtist>>;
  searchArtist(name: string): Promise<ProviderCandidate[]>;
  /** Returns a playable URL, or null if the track has no preview any more. */
  refreshPreview(trackExternalId: string): Promise<string | null>;
}
