/**
 * MusicApp
 * ─────────────────────────────────────────────────────────────────
 * Backed by MusicService → YouTubeMusicProvider (when VITE_YOUTUBE_API_KEY is set)
 *                        → MockMusicProvider (demo library fallback)
 *
 * Search prefixes (YouTube provider):
 *   "song name"          → video search (Music category)
 *   "artist:Ed Sheeran"  → channel search
 *   "playlist:chillhop"  → playlist search
 *   "album:Divide"       → playlist/album search
 */

import { useState, useEffect, useRef } from "react";
import { SparkIcon } from "../../components/icons/SparkIcons";
import { NowPlayingCard } from "./NowPlayingCard";
import { PlaybackControls } from "./PlaybackControls";
import { ProgressBar } from "./ProgressBar";
import { SearchResults } from "./SearchResults";
import { useMusic } from "../../hooks/useMusic";

// ─── Search hint chips ───────────────────────────────────────────
// Each chip is a fixed-height flex container so text is optically
// centred in the oval regardless of font rendering.

const YOUTUBE_HINTS = [
  { label: "Songs",    prefix: "",          placeholder: "Search songs…" },
  { label: "Artist",   prefix: "artist:",   placeholder: "artist: Ed Sheeran" },
  { label: "Playlist", prefix: "playlist:", placeholder: "playlist: workout mix" },
  { label: "Album",    prefix: "album:",    placeholder: "album: Divide" },
];

function SearchHints({ onSelect }: { onSelect: (prefix: string) => void }) {
  return (
    <div style={{
      display:        "flex",
      alignItems:     "center",
      gap:            6,
      overflowX:      "auto",
      scrollbarWidth: "none",
      paddingBottom:  1,
    }}>
      {YOUTUBE_HINTS.map((h) => (
        <button
          key={h.label}
          onClick={() => onSelect(h.prefix)}
          style={{
            flexShrink: 0,
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            height: "clamp(22px, 3.5svh, 28px)",
            padding: "0 var(--spark-space-3)",
            borderRadius: "var(--spark-r-full)",
            background: "var(--spark-surface-raised)",
            border: "1px solid var(--spark-border)",
            color: "var(--spark-text-secondary)",
            fontSize: "var(--spark-text-sm)",
            fontWeight: 600, cursor: "pointer", lineHeight: 1,
            whiteSpace: "nowrap",
            transition: "background 130ms var(--spark-ease), transform 130ms var(--spark-ease)",
          }}
          onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.94)"; }}
          onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
        >
          {h.label}
        </button>
      ))}
    </div>
  );
}

// ─── MusicApp ────────────────────────────────────────────────────

export function MusicApp() {
  const { state, search, clearSearch } = useMusic();
  const [query, setQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [activePrefix, setActivePrefix] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const isYouTube = state.providerName === "YouTube";

  // Load full library on mount for mock provider
  useEffect(() => {
    if (state.status === "idle" && state.searchResults.length === 0 && !isYouTube) {
      search("all");
    }
  }, [state.status, isYouTube]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = () => {
    const q = (activePrefix + query).trim();
    if (q) search(q);
    else if (!isYouTube) search("all");
  };

  const handleHintSelect = (prefix: string) => {
    setActivePrefix(prefix);
    setShowSearch(true);
    setQuery("");
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleClose = () => {
    setShowSearch(false);
    setQuery("");
    setActivePrefix("");
    if (!isYouTube) {
      // Keep library visible for mock provider
    } else {
      clearSearch();
    }
  };

  const isSearching = showSearch || state.searchResults.length > 0 || state.searching;
  const isOffline = state.status === "offline";
  const hasError = !!state.error;

  // Placeholder text based on active prefix
  const placeholder = isYouTube
    ? (YOUTUBE_HINTS.find((h) => h.prefix === activePrefix)?.placeholder ?? "Search YouTube Music…")
    : "Search demo library…";

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* ── Offline / Error Banner ──────────────────────────────── */}
      {(isOffline || (hasError && !state.searching)) && (
        <div
          className="flex items-start gap-2 px-5 py-2.5"
          style={{
            background: isOffline ? "var(--spark-warning-bg)" : "var(--spark-danger-bg)",
            borderBottom: "1px solid var(--spark-border)",
          }}
        >
          <SparkIcon.Info
            size={13}
            style={{ marginTop: 1, flexShrink: 0 }}
            color={isOffline ? "var(--spark-warning)" : "var(--spark-danger)"}
          />
          <p
            className="text-[11px] leading-relaxed"
            style={{ color: isOffline ? "var(--spark-warning)" : "var(--spark-danger)" }}
          >
            {state.error ?? "Music provider unavailable"}
          </p>
        </div>
      )}

      {/* ── Main content ────────────────────────────────────────── */}
      <div style={{
        display: "flex", flex: 1, flexDirection: "column", alignItems: "center",
        overflow: "hidden",
        padding: "var(--spark-content-py) var(--spark-content-px) var(--spark-space-3)",
      }}>
        {isSearching ? (
          /* ── Search / results view ──────────────────────────── */
          <div className="flex w-full flex-1 flex-col overflow-hidden gap-2">
            {/* Search input bar */}
            <div style={{
              display: "flex", alignItems: "center",
              gap: "var(--spark-space-2)",
              height: "clamp(36px, 6svh, 44px)",
              paddingLeft: "var(--spark-space-3)", paddingRight: "var(--spark-space-2)",
              flexShrink: 0,
              borderRadius: "var(--spark-r-md)",
              background: "var(--spark-surface-raised)",
              border: "1px solid var(--spark-border-focus)",
            }}>
              {/* Search icon — explicitly flex-centred */}
              <span style={{
                display:        "flex",
                alignItems:     "center",
                justifyContent: "center",
                flexShrink:     0,
                width:          16,
                height:         16,
              }}>
                <SparkIcon.Search size={14} color="var(--spark-text-tertiary)" />
              </span>

              {/* Active prefix badge */}
              {activePrefix && (
                <span style={{
                  flexShrink:    0,
                  display:       "inline-flex",
                  alignItems:    "center",
                  height:        20,
                  padding:       "0 6px",
                  borderRadius:  4,
                  background:    "var(--spark-accent-muted)",
                  color:         "var(--spark-accent)",
                  fontSize:      10,
                  fontWeight:    700,
                  lineHeight:    1,
                }}>
                  {activePrefix.replace(":", "")}
                </span>
              )}

              <input
                ref={inputRef}
                autoFocus={showSearch}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
                placeholder={placeholder}
                style={{
                  flex:       1,
                  background: "transparent",
                  border:     "none",
                  outline:    "none",
                  fontSize:   13,
                  color:      "var(--spark-text-primary)",
                  fontFamily: "var(--spark-font-body)",
                  lineHeight: 1,
                  minWidth:   0,
                }}
              />

              {/* Close button — explicit 28×28 flex square so icon centres perfectly */}
              <button
                onClick={handleClose}
                style={{
                  display:        "flex",
                  alignItems:     "center",
                  justifyContent: "center",
                  flexShrink:     0,
                  width:          28,
                  height:         28,
                  borderRadius:   "50%",
                  background:     "transparent",
                  border:         "none",
                  cursor:         "pointer",
                  color:          "var(--spark-text-tertiary)",
                  transition:     "background 130ms var(--spark-ease)",
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--spark-surface-overlay)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
              >
                <SparkIcon.Close size={13} color="var(--spark-text-tertiary)" />
              </button>
            </div>

            {/* Type hints — YouTube only */}
            {isYouTube && (
              <div className="flex-shrink-0">
                <SearchHints onSelect={handleHintSelect} />
              </div>
            )}

            {/* Results */}
            <div className="flex-1 overflow-hidden">
              <SearchResults />
            </div>
          </div>
        ) : (
          /* ── Now playing view ───────────────────────────────── */
          <div className="flex w-full flex-1 flex-col items-center justify-center gap-5">
            <NowPlayingCard />
            {state.currentTrack && state.currentTrack.duration !== null && (
              <div className="w-full max-w-[300px]">
                <ProgressBar
                  position={state.position}
                  duration={state.currentTrack.duration}
                />
              </div>
            )}
          </div>
        )}

        {/* ── Bottom controls ──────────────────────────────────── */}
        <div className="w-full max-w-[300px] space-y-3 flex-shrink-0 mt-2">
          <PlaybackControls />

          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            {/* Library / now-playing toggle */}
            <button
              onClick={() => {
                if (isSearching) {
                  handleClose();
                } else {
                  setShowSearch(false);
                  if (!isYouTube) search("all");
                  setShowSearch(true);
                }
              }}
              disabled={isOffline}
              style={{
                display:       "flex",
                alignItems:    "center",
                gap:           5,
                padding:       "5px 12px",
                borderRadius:  "var(--spark-r-full)",
                fontSize:      11,
                fontWeight:    600,
                cursor:        isOffline ? "not-allowed" : "pointer",
                opacity:       isOffline ? 0.3 : 1,
                background:    isSearching ? "var(--spark-accent-muted)" : "var(--spark-surface-raised)",
                border:        `1px solid ${isSearching ? "rgba(91,147,255,0.3)" : "var(--spark-border)"}`,
                color:         isSearching ? "var(--spark-accent)" : "var(--spark-text-secondary)",
                transition:    "background 130ms var(--spark-ease), transform 130ms var(--spark-ease)",
                lineHeight:    1,
              }}
              onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.95)"; }}
              onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
            >
              {isSearching
                ? (
                  <>
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 12, height: 12, flexShrink: 0 }}>
                      <SparkIcon.Close size={10} color="currentColor" />
                    </span>
                    <span>Now Playing</span>
                  </>
                )
                : (
                  <>
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 12, height: 12, flexShrink: 0 }}>
                      <SparkIcon.Library size={10} color="currentColor" />
                    </span>
                    <span>{state.providerName}</span>
                  </>
                )}
            </button>

            {/* Search button */}
            {!isSearching && !isOffline && (
              <button
                onClick={() => { setShowSearch(true); setTimeout(() => inputRef.current?.focus(), 50); }}
                style={{
                  display:    "flex",
                  alignItems: "center",
                  gap:        5,
                  padding:    "5px 12px",
                  borderRadius: "var(--spark-r-full)",
                  fontSize:   11,
                  fontWeight: 600,
                  cursor:     "pointer",
                  background: "var(--spark-surface-raised)",
                  border:     "1px solid var(--spark-border)",
                  color:      "var(--spark-text-secondary)",
                  lineHeight: 1,
                  transition: "transform 130ms var(--spark-ease)",
                }}
                onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.95)"; }}
                onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
              >
                <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 12, height: 12, flexShrink: 0 }}>
                  <SparkIcon.Search size={10} color="currentColor" />
                </span>
                <span>Search</span>
              </button>
            )}

            {/* Voice search */}
            {isYouTube && !isOffline && (
              <button
                style={{
                  display:        "flex",
                  alignItems:     "center",
                  justifyContent: "center",
                  width:          28,
                  height:         28,
                  borderRadius:   "50%",
                  background:     "var(--spark-accent-muted)",
                  border:         "1px solid rgba(91,147,255,0.2)",
                  color:          "var(--spark-accent)",
                  cursor:         "pointer",
                  flexShrink:     0,
                  transition:     "transform 130ms var(--spark-ease)",
                }}
                onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.9)"; }}
                onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
                title="Voice search (coming soon)"
              >
                <SparkIcon.Mic size={12} color="var(--spark-accent)" />
              </button>
            )}
          </div>

          {/* YouTube search hint */}
          {isYouTube && !isSearching && !isOffline && (
            <p className="text-center text-[10px]" style={{ color: "var(--spark-text-tertiary)" }}>
              Try: "artist:Ed Sheeran" · "playlist:chill" · "album:Divide"
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
