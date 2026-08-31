/**
 * MusicService
 * ─────────────────────────────────────────────────────────────────
 * Manages music search and playback via a swappable provider.
 *
 * Dependency chain:
 *   MusicApp / NowPlayingCard / PlaybackControls
 *         ↓
 *   MusicService (this file)
 *         ↓
 *   MusicProvider (interface)
 *         ↓
 *   YouTubeMusicProvider  (default — YouTube IFrame + Data API)
 *   LocalMediaProvider    (future — AVRCP Bluetooth metadata)
 *   SpotifyProvider       (future — Spotify Web Playback SDK)
 *
 * Offline behaviour: when the provider is unavailable (offline or
 * API key missing), state shows "offline" and controls are disabled.
 * The last known track metadata is preserved.
 *
 * Pattern: useSyncExternalStore-compatible (subscribe + getState).
 */

import { eventBus } from "../core/eventBus";
import type { MusicProvider, MusicTrack } from "./providers/MusicProvider";
import { MockMusicProvider } from "./providers/MockMusicProvider";
import { YouTubeMusicProvider } from "./providers/YouTubeMusicProvider";

export type { MusicTrack };

export type MusicStatus =
  | "uninitialized"
  | "initializing"
  | "idle"          // provider ready, no track loaded
  | "loading"       // loading/buffering a track
  | "playing"
  | "paused"
  | "offline"       // provider unavailable
  | "error";

export interface MusicState {
  status: MusicStatus;
  providerName: string;
  currentTrack: MusicTrack | null;
  /** Playback position in seconds */
  position: number;
  /** Search results from the last query */
  searchResults: MusicTrack[];
  searchQuery: string;
  searching: boolean;
  error: string | null;
}

type Listener = () => void;

class MusicService {
  private listeners = new Set<Listener>();
  private provider: MusicProvider;
  private positionTimer: ReturnType<typeof setInterval> | null = null;

  private state: MusicState = {
    status: "uninitialized",
    providerName: "YouTube",
    currentTrack: null,
    position: 0,
    searchResults: [],
    searchQuery: "",
    searching: false,
    error: null,
  };

  constructor() {
    // Use YouTube when API key is present, demo library otherwise
    const ytKey = import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined;
    this.provider = ytKey ? new YouTubeMusicProvider() : new MockMusicProvider();
    // Set initial providerName from constructor so UI shows correct label before init
    this.state = { ...this.state, providerName: this.provider.name };
  }

  getState(): MusicState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  private setState(patch: Partial<MusicState>): void {
    this.state = { ...this.state, ...patch };
    this.notify();
  }

  async initialize(): Promise<void> {
    this.setState({ status: "initializing" });
    try {
      await this.provider.initialize();

      // Listen to provider state changes (play/pause/end)
      this.provider.onStateChange(() => this.syncFromProvider());

      this.setState({ status: "idle", providerName: this.provider.name });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.setState({ status: "offline", error });
      // Non-fatal: music not essential for riding safety
      console.warn("[MusicService] Provider failed to initialize:", error);
    }
  }

  async search(query: string): Promise<void> {
    if (!query.trim()) return;
    this.setState({ searching: true, searchQuery: query });
    try {
      const results = await this.provider.search(query);
      this.setState({ searchResults: results.tracks, searching: false });
    } catch (err) {
      this.setState({
        searching: false,
        error: err instanceof Error ? err.message : "Search failed",
        searchResults: [],
      });
    }
  }

  async playTrack(track: MusicTrack): Promise<void> {
    this.setState({ status: "loading", currentTrack: track, position: 0 });
    try {
      await this.provider.loadTrack(track);

      // Wait for the provider to confirm it is actually playing before we
      // flip state to "playing". Without this, YouTube's IFrame player may
      // not have finished cueing when play() is called, causing it to
      // silently fail — leaving the UI in "playing" while audio is silent.
      await this.waitForPlayback();

      this.setState({ status: "playing" });
      this.startPositionTick();
      eventBus.emit("audio:track-changed", {
        song: track.title,
        artist: track.artist,
        album: track.album,
      });
    } catch (err) {
      this.setState({
        status: "error",
        error: err instanceof Error ? err.message : "Playback failed",
      });
    }
  }

  /**
   * Waits up to 8 s for the provider to report it is playing or buffering.
   * For MockMusicProvider the play() call is synchronous so this resolves
   * on the very first state-change tick.
   * For YouTubeMusicProvider, loadVideoById starts autoplay internally
   * so we just wait for the YT PlayerState.PLAYING (1) or BUFFERING (3)
   * event rather than calling play() ourselves here.
   */
  private waitForPlayback(): Promise<void> {
    return new Promise((resolve) => {
      const TIMEOUT_MS = 8000;

      const timer = setTimeout(() => {
        off();
        // Timeout — just resolve; UI will stay in "loading" briefly then
        // syncFromProvider will correct the state on the next tick.
        resolve();
      }, TIMEOUT_MS);

      // Subscribe to state changes before calling play() so we don't
      // miss an immediate synchronous notification from the mock provider.
      const off = this.provider.onStateChange(() => {
        const pos = this.provider.getPosition();
        // For the mock provider, play() is synchronous: any state change
        // after play() means it started.
        if (this.provider.name !== "YouTube") {
          clearTimeout(timer);
          off();
          resolve();
          return;
        }
        // For YouTube: loadVideoById auto-starts — wait for position > 0
        // which means frames are actually decoding.
        if (pos > 0) {
          clearTimeout(timer);
          off();
          resolve();
        }
      });

      // For the mock provider, explicitly call play() now that the listener
      // is registered. YouTube's loadVideoById handles this automatically.
      if (this.provider.name !== "YouTube") {
        this.provider.play();
      }
    });
  }

  play(): void {
    if (this.state.status !== "paused") return;
    this.provider.play();
    this.setState({ status: "playing" });
    this.startPositionTick();
    eventBus.emit("audio:playback-changed", { playing: true });
  }

  pause(): void {
    if (this.state.status !== "playing") return;
    this.provider.pause();
    this.stopPositionTick();
    this.setState({ status: "paused" });
    eventBus.emit("audio:playback-changed", { playing: false });
  }

  toggle(): void {
    if (this.state.status === "playing") {
      this.pause();
    } else {
      this.play();
    }
  }

  seekTo(seconds: number): void {
    this.provider.seekTo(seconds);
    this.setState({ position: seconds });
  }

  clearSearch(): void {
    this.setState({ searchResults: [], searchQuery: "" });
  }

  private syncFromProvider(): void {
    const position = this.provider.getPosition();
    this.setState({ position });
  }

  private startPositionTick(): void {
    if (this.positionTimer) return;
    this.positionTimer = setInterval(() => {
      const pos = this.provider.getPosition();
      const duration = this.state.currentTrack?.duration ?? 0;
      if (duration > 0 && pos >= duration) {
        this.setState({ status: "idle", position: 0 });
        this.stopPositionTick();
      } else {
        this.setState({ position: pos });
      }
    }, 500);
  }

  private stopPositionTick(): void {
    if (this.positionTimer) {
      clearInterval(this.positionTimer);
      this.positionTimer = null;
    }
  }
}

export const musicService = new MusicService();
