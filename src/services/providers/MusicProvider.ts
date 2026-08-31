/**
 * MusicProvider Interface
 * ─────────────────────────────────────────────────────────────────
 * The contract every music backend must implement.
 * MusicService depends only on this interface — never on a concrete
 * provider. Providers are selected at runtime based on availability.
 *
 * Current providers:
 *   YouTubeMusicProvider  — YouTube IFrame API (search + embedded playback)
 *   LocalMediaProvider    — future: AVRCP Bluetooth media metadata
 *
 * Why YouTube IFrame and not YouTube Music API?
 * YouTube Music has no public third-party playback API. The YouTube
 * IFrame Player API is the only supported, legal mechanism for
 * embedding YouTube playback outside youtube.com. It requires an
 * internet connection and renders in a browser context — both of
 * which are available in the Chromium kiosk runtime.
 *
 * Limitation: YouTube IFrame cannot be hidden/invisible — it must
 * render a visible player element. The Music app renders it at 0×0
 * off-screen and drives it via the JS API.
 */

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  /** Duration in seconds. null if unknown. */
  duration: number | null;
  /** Thumbnail URL from the provider */
  artworkUrl: string | null;
  /** Provider-specific URI (videoId for YouTube, URI for Spotify, etc.) */
  providerUri: string;
}

export interface MusicSearchResult {
  tracks: MusicTrack[];
  query: string;
}

export type MusicProviderStatus =
  | "uninitialized"
  | "initializing"
  | "ready"
  | "offline"
  | "error";

export interface MusicProviderState {
  status: MusicProviderStatus;
  providerName: string;
  /** Human-readable error if status === "error" */
  error: string | null;
}

/**
 * Core provider interface.
 * All methods return Promises — providers may be async (API calls,
 * device negotiation, etc.).
 */
export interface MusicProvider {
  readonly name: string;

  /** Initialize the provider. Called once at boot. */
  initialize(): Promise<void>;

  /** Current provider status */
  getStatus(): MusicProviderStatus;

  /** Search for tracks */
  search(query: string): Promise<MusicSearchResult>;

  /** Load and prepare a track for playback */
  loadTrack(track: MusicTrack): Promise<void>;

  /** Start / resume playback */
  play(): void;

  /** Pause playback */
  pause(): void;

  /** Seek to position (seconds) */
  seekTo(seconds: number): void;

  /** Get current playback position (seconds) */
  getPosition(): number;

  /** Subscribe to position/state changes. Returns unsubscribe fn. */
  onStateChange(cb: () => void): () => void;

  /** Clean up resources */
  destroy(): void;
}
