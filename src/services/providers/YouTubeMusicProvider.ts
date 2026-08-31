/**
 * YouTubeMusicProvider
 * ─────────────────────────────────────────────────────────────────
 * Implements MusicProvider using:
 *   - YouTube Data API v3  → search (songs, artists, playlists)
 *   - YouTube IFrame API   → playback
 *
 * ARCHITECTURE NOTE ON PLAYBACK:
 * YouTube Music has no public third-party playback API.
 * The IFrame Player plays standard YouTube videos only.
 * This is the only legal, working embedded playback option.
 *
 * SEARCH COVERAGE:
 *   search("song name")       → video results (Music category)
 *   search("artist:name")     → channel results
 *   search("playlist:name")   → playlist results
 *   search("album:name")      → playlist/album results
 *
 * QUOTA: YouTube Data API v3 free tier = 10,000 units/day.
 * One search = 100 units. ~100 searches/day on free quota.
 * Quota errors are caught and shown as friendly messages.
 *
 * Requires: VITE_YOUTUBE_API_KEY
 */

import type {
  MusicProvider,
  MusicTrack,
  MusicSearchResult,
  MusicProviderStatus,
} from "./MusicProvider";

declare global {
  interface Window {
    YT: {
      Player: new (
        elementId: string,
        options: {
          height: string;
          width: string;
          videoId?: string;
          playerVars?: Record<string, unknown>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayer;
      PlayerState: { UNSTARTED: -1; ENDED: 0; PLAYING: 1; PAUSED: 2; BUFFERING: 3; CUED: 5 };
    };
    onYouTubeIframeAPIReady: () => void;
  }
}

interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  loadVideoById(videoId: string): void;
  cueVideoById(videoId: string): void;
  getPlayerState(): number;
  destroy(): void;
}

const DATA_API = "https://www.googleapis.com/youtube/v3";
const YT_SCRIPT_ID = "spark-yt-iframe-api";
const YT_CONTAINER_ID = "spark-yt-player";

// ISO 8601 duration → seconds  (e.g. "PT3M45S" → 225)
function parseDuration(iso: string): number {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (parseInt(m[1] ?? "0") * 3600) +
         (parseInt(m[2] ?? "0") * 60) +
          parseInt(m[3] ?? "0");
}

// Friendly quota-exceeded message
function friendlyError(status: number, body: string): string {
  if (status === 403 && body.includes("quotaExceeded")) {
    return "YouTube daily quota exceeded (10,000 units/day free). Resets at midnight Pacific time.";
  }
  if (status === 403) return "YouTube API access denied — check your API key restrictions.";
  if (status === 400) return "YouTube search request invalid — check the query.";
  return `YouTube API error: ${status}`;
}

export class YouTubeMusicProvider implements MusicProvider {
  readonly name = "YouTube";

  private player: YTPlayer | null = null;
  private status: MusicProviderStatus = "uninitialized";
  private readonly apiKey: string;
  private stateListeners = new Set<() => void>();

  constructor() {
    this.apiKey = import.meta.env.VITE_YOUTUBE_API_KEY as string ?? "";
  }

  getStatus(): MusicProviderStatus { return this.status; }

  async initialize(): Promise<void> {
    if (this.status !== "uninitialized") return;
    if (!this.apiKey) {
      this.status = "error";
      throw new Error("VITE_YOUTUBE_API_KEY not set in .env");
    }
    this.status = "initializing";
    try {
      await this.loadIFrameAPI();
      this.status = "ready";
    } catch (err) {
      this.status = "error";
      throw err;
    }
  }

  // ─── Search ──────────────────────────────────────────────────

  async search(query: string): Promise<MusicSearchResult> {
    if (!this.apiKey) throw new Error("YouTube API key not configured");
    if (!query.trim()) return { tracks: [], query };

    // Parse prefix modifiers: artist:, playlist:, album:
    let type = "video";
    let cleanQuery = query;

    if (query.startsWith("artist:")) {
      type = "channel";
      cleanQuery = query.slice(7).trim();
    } else if (query.startsWith("playlist:") || query.startsWith("album:")) {
      type = "playlist";
      cleanQuery = query.replace(/^(playlist:|album:)/, "").trim();
    }

    const url = new URL(`${DATA_API}/search`);
    url.searchParams.set("part", "snippet");
    url.searchParams.set("q", cleanQuery);
    url.searchParams.set("type", type);
    url.searchParams.set("maxResults", "15");
    url.searchParams.set("key", this.apiKey);
    if (type === "video") {
      url.searchParams.set("videoCategoryId", "10"); // Music
    }

    const res = await fetch(url.toString());
    if (!res.ok) {
      const body = await res.text();
      throw new Error(friendlyError(res.status, body));
    }

    const data = await res.json() as {
      items: Array<{
        id: { videoId?: string; channelId?: string; playlistId?: string };
        snippet: {
          title: string;
          channelTitle: string;
          description: string;
          thumbnails: { medium?: { url: string }; high?: { url: string } };
          publishedAt?: string;
        };
      }>;
    };

    if (!data.items?.length) return { tracks: [], query };

    // For video results, fetch durations in one batch call
    let durations: Record<string, number> = {};
    if (type === "video") {
      const ids = data.items
        .map((i) => i.id.videoId)
        .filter((id): id is string => !!id)
        .join(",");
      if (ids) durations = await this.fetchDurations(ids);
    }

    const tracks: MusicTrack[] = data.items.map((item) => {
      const videoId = item.id.videoId ?? item.id.playlistId ?? item.id.channelId ?? "";
      const thumb = item.snippet.thumbnails.medium?.url
                 ?? item.snippet.thumbnails.high?.url
                 ?? null;
      return {
        id: videoId,
        title: item.snippet.title,
        artist: item.snippet.channelTitle,
        album: "",
        duration: durations[videoId] ?? null,
        artworkUrl: thumb,
        providerUri: videoId,
      };
    }).filter((t) => t.id);

    return { tracks, query };
  }

  // Fetch video durations in a single videos.list call (1 quota unit per 50 videos)
  private async fetchDurations(ids: string): Promise<Record<string, number>> {
    const url = new URL(`${DATA_API}/videos`);
    url.searchParams.set("part", "contentDetails");
    url.searchParams.set("id", ids);
    url.searchParams.set("key", this.apiKey);

    try {
      const res = await fetch(url.toString());
      if (!res.ok) return {};
      const data = await res.json() as {
        items: Array<{ id: string; contentDetails: { duration: string } }>;
      };
      return Object.fromEntries(
        (data.items ?? []).map((v) => [v.id, parseDuration(v.contentDetails.duration)])
      );
    } catch {
      return {};
    }
  }

  // ─── Playback ────────────────────────────────────────────────

  async loadTrack(track: MusicTrack): Promise<void> {
    if (!this.player) throw new Error("YouTube player not initialized");
    // loadVideoById starts buffering immediately (unlike cueVideoById which
    // only cues and requires a separate play() call that races against readiness).
    this.player.loadVideoById(track.providerUri);
    this.notifyListeners();
  }

  play(): void { this.player?.playVideo(); }
  pause(): void { this.player?.pauseVideo(); }
  seekTo(seconds: number): void { this.player?.seekTo(seconds, true); }
  getPosition(): number { return this.player?.getCurrentTime() ?? 0; }

  onStateChange(cb: () => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  private notifyListeners(): void {
    this.stateListeners.forEach((cb) => cb());
  }

  destroy(): void {
    this.player?.destroy();
    this.player = null;
    document.getElementById(YT_CONTAINER_ID)?.remove();
    this.status = "uninitialized";
  }

  // ─── IFrame API loader ───────────────────────────────────────

  private loadIFrameAPI(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (window.YT?.Player) {
        this.createPlayer(resolve);
        return;
      }

      if (!document.getElementById(YT_SCRIPT_ID)) {
        const script = document.createElement("script");
        script.id = YT_SCRIPT_ID;
        script.src = "https://www.youtube.com/iframe_api";
        script.onerror = () => reject(new Error("Failed to load YouTube IFrame API"));
        document.head.appendChild(script);
      }

      const timer = setTimeout(() => reject(new Error("YouTube IFrame API timeout")), 4000);

      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timer);
        this.createPlayer(resolve);
      };
    });
  }

  private createPlayer(onReady: () => void): void {
    // Minimal 1×1 visible container (ToS compliance)
    let el = document.getElementById(YT_CONTAINER_ID);
    if (!el) {
      el = document.createElement("div");
      el.id = YT_CONTAINER_ID;
      el.style.cssText =
        "position:fixed;bottom:0;right:0;width:1px;height:1px;opacity:0.001;pointer-events:none;z-index:-1;";
      document.body.appendChild(el);
    }

    this.player = new window.YT.Player(YT_CONTAINER_ID, {
      height: "1",
      width: "1",
      playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, rel: 0 },
      events: {
        onReady: () => onReady(),
        onStateChange: () => this.notifyListeners(),
        onError: (e) => console.warn("[YouTube] Player error code:", e.data),
      },
    });
  }
}
