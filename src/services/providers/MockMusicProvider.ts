/**
 * MockMusicProvider
 * ─────────────────────────────────────────────────────────────────
 * Implements MusicProvider with local mock data.
 * No API key. No billing. No network.
 *
 * Used until a real music provider is configured (Spotify Web SDK,
 * self-hosted Navidrome, or YouTube when you have a key).
 *
 * The MusicProvider interface is unchanged — swap this out by
 * replacing the import in MusicService constructor. Nothing else changes.
 */

import type {
  MusicProvider,
  MusicTrack,
  MusicSearchResult,
  MusicProviderStatus,
} from "./MusicProvider";

const MOCK_LIBRARY: MusicTrack[] = [
  {
    id: "mock-1",
    title: "Perfect",
    artist: "Ed Sheeran",
    album: "÷ (Divide)",
    duration: 263,
    artworkUrl: null,
    providerUri: "mock-1",
  },
  {
    id: "mock-2",
    title: "Blinding Lights",
    artist: "The Weeknd",
    album: "After Hours",
    duration: 200,
    artworkUrl: null,
    providerUri: "mock-2",
  },
  {
    id: "mock-3",
    title: "Shape of You",
    artist: "Ed Sheeran",
    album: "÷ (Divide)",
    duration: 234,
    artworkUrl: null,
    providerUri: "mock-3",
  },
  {
    id: "mock-4",
    title: "Levitating",
    artist: "Dua Lipa",
    album: "Future Nostalgia",
    duration: 203,
    artworkUrl: null,
    providerUri: "mock-4",
  },
  {
    id: "mock-5",
    title: "Kesariya",
    artist: "Arijit Singh",
    album: "Brahmastra",
    duration: 268,
    artworkUrl: null,
    providerUri: "mock-5",
  },
  {
    id: "mock-6",
    title: "Roja Jaaneman",
    artist: "A.R. Rahman",
    album: "Roja",
    duration: 270,
    artworkUrl: null,
    providerUri: "mock-6",
  },
];

export class MockMusicProvider implements MusicProvider {
  readonly name = "Demo Library";

  private status: MusicProviderStatus = "uninitialized";
  private currentTrack: MusicTrack | null = null;
  private playing = false;
  private position = 0;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | null = null;

  getStatus(): MusicProviderStatus {
    return this.status;
  }

  async initialize(): Promise<void> {
    // Instant — no network, no script loading
    this.status = "ready";
  }

  async search(query: string): Promise<MusicSearchResult> {
    const q = query.toLowerCase();
    const tracks = MOCK_LIBRARY.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    );
    // If no match, return all (show full library)
    return { tracks: tracks.length > 0 ? tracks : MOCK_LIBRARY, query };
  }

  async loadTrack(track: MusicTrack): Promise<void> {
    this.currentTrack = track;
    this.position = 0;
    this.playing = false;
    // Do NOT notify here — callers (MusicService.waitForPlayback) register
    // their state-change listener right after loadTrack returns, then call
    // play(). Notifying during load would fire listeners before play() runs.
  }

  play(): void {
    if (!this.currentTrack || this.playing) return;
    this.playing = true;
    this.startTick();
    this.notify();
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    this.stopTick();
    this.notify();
  }

  seekTo(seconds: number): void {
    this.position = seconds;
    this.notify();
  }

  getPosition(): number {
    return this.position;
  }

  onStateChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb());
  }

  private startTick(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (!this.playing || !this.currentTrack) return;
      const dur = this.currentTrack.duration ?? 300;
      this.position = Math.min(this.position + 0.5, dur);
      if (this.position >= dur) {
        this.playing = false;
        this.stopTick();
      }
      this.notify();
    }, 500);
  }

  private stopTick(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  destroy(): void {
    this.stopTick();
    this.status = "uninitialized";
  }
}
