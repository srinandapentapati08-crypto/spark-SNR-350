import { SparkIcon } from "../../components/icons/SparkIcons";
import { useMusic } from "../../hooks/useMusic";
import { formatDuration } from "../../utils/format";

export function SearchResults() {
  const { state, playTrack } = useMusic();

  if (state.searching) {
    return (
      <div style={{
        display:        "flex",
        flexDirection:  "column",
        alignItems:     "center",
        justifyContent: "center",
        gap:            10,
        padding:        "32px 0",
      }}>
        <div style={{
          width:        26,
          height:       26,
          borderRadius: "50%",
          border:       "2px solid var(--spark-border)",
          borderTopColor: "var(--spark-accent)",
          animation:    "spark-spin-cw 700ms linear infinite",
        }} />
        <p style={{ fontSize: 11, color: "var(--spark-text-tertiary)" }}>
          Searching {state.providerName}…
        </p>
      </div>
    );
  }

  if (state.searchResults.length === 0 && !state.searching) {
    if (state.searchQuery) {
      return (
        <div style={{
          display:        "flex",
          flexDirection:  "column",
          alignItems:     "center",
          justifyContent: "center",
          gap:            6,
          padding:        "32px 0",
          textAlign:      "center",
        }}>
          <p style={{ fontSize: 13, fontWeight: 500, color: "var(--spark-text-secondary)" }}>
            No results for "{state.searchQuery}"
          </p>
          {state.providerName === "YouTube" && (
            <p style={{ fontSize: 11, color: "var(--spark-text-tertiary)" }}>
              Try "artist:name" or "playlist:name"
            </p>
          )}
        </div>
      );
    }
    return null;
  }

  const isYouTube = state.providerName === "YouTube";

  return (
    <div style={{ display: "flex", flexDirection: "column", overflow: "hidden", height: "100%" }}>
      {/* Section label */}
      <p style={{
        marginBottom:  8,
        flexShrink:    0,
        fontSize:      9.5,
        fontWeight:    600,
        textTransform: "uppercase",
        letterSpacing: "0.18em",
        color:         "var(--spark-text-tertiary)",
      }}>
        {state.searchQuery
          ? `${state.providerName} · "${state.searchQuery}"`
          : `${state.providerName} Library`}
      </p>

      {/* List */}
      <div style={{ flex: 1, overflowY: "auto", paddingRight: 2, display: "flex", flexDirection: "column", gap: 2 }}>
        {state.searchResults.map((track) => {
          const isPlaying = state.currentTrack?.id === track.id && state.status === "playing";
          const isLoaded  = state.currentTrack?.id === track.id;

          return (
            <button
              key={track.id}
              onClick={() => playTrack(track)}
              style={{
                display:      "flex",
                alignItems:   "center",
                gap:          10,
                width:        "100%",
                padding:      "8px 10px",
                borderRadius: "var(--spark-r-md)",
                background:   isLoaded ? "var(--spark-accent-muted)" : "transparent",
                border:       `1px solid ${isLoaded ? "rgba(91,147,255,0.25)" : "transparent"}`,
                textAlign:    "left",
                cursor:       "pointer",
                transition:   "background 130ms var(--spark-ease), border-color 130ms var(--spark-ease), transform 130ms var(--spark-ease)",
              }}
              onMouseEnter={(e) => {
                if (!isLoaded) {
                  (e.currentTarget as HTMLElement).style.background = "var(--spark-surface-raised)";
                  (e.currentTarget as HTMLElement).style.borderColor = "var(--spark-border)";
                }
              }}
              onMouseLeave={(e) => {
                if (!isLoaded) {
                  (e.currentTarget as HTMLElement).style.background = "transparent";
                  (e.currentTarget as HTMLElement).style.borderColor = "transparent";
                }
              }}
              onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.98)"; }}
              onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
            >
              {/* Artwork */}
              <div style={{
                position:       "relative",
                flexShrink:     0,
                width:          38,
                height:         38,
                borderRadius:   "var(--spark-r-sm)",
                background:     "var(--spark-surface-overlay)",
                overflow:       "hidden",
                display:        "flex",
                alignItems:     "center",
                justifyContent: "center",
                border:         isLoaded ? "1px solid rgba(91,147,255,0.3)" : "1px solid var(--spark-border)",
              }}>
                {track.artworkUrl ? (
                  <img src={track.artworkUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  <SparkIcon.Music size={14} color="var(--spark-text-tertiary)" />
                )}
                {/* Playing overlay */}
                {isPlaying && (
                  <div style={{
                    position:       "absolute",
                    inset:          0,
                    background:     "rgba(0,0,0,0.5)",
                    display:        "flex",
                    alignItems:     "center",
                    justifyContent: "center",
                  }}>
                    {/* Equaliser bars — indicates actively playing */}
                    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 14 }}>
                      {[0.6, 1, 0.75].map((h, i) => (
                        <div key={i} style={{
                          width:        3,
                          height:       `${h * 100}%`,
                          borderRadius: 2,
                          background:   "var(--spark-accent)",
                          animation:    `spark-equaliser 0.8s ease-in-out ${i * 0.2}s infinite alternate`,
                        }} />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Track info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{
                  fontSize:     12,
                  fontWeight:   500,
                  lineHeight:   1.3,
                  color:        isLoaded ? "var(--spark-accent)" : "var(--spark-text-primary)",
                  overflow:     "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace:   "nowrap",
                  transition:   "color 200ms var(--spark-ease)",
                }}>
                  {track.title}
                </p>
                <p style={{
                  fontSize:     10.5,
                  color:        "var(--spark-text-tertiary)",
                  overflow:     "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace:   "nowrap",
                  lineHeight:   1.3,
                  marginTop:    1,
                }}>
                  {track.artist}
                </p>
              </div>

              {/* Duration / YT badge */}
              {track.duration !== null ? (
                <span style={{
                  flexShrink:         0,
                  fontSize:           9.5,
                  fontVariantNumeric: "tabular-nums",
                  color:              "var(--spark-text-tertiary)",
                  fontFamily:         "var(--spark-font-mono)",
                }}>
                  {formatDuration(track.duration)}
                </span>
              ) : isYouTube ? (
                <span style={{
                  flexShrink:    0,
                  fontSize:      9,
                  fontWeight:    600,
                  color:         "var(--spark-text-tertiary)",
                  letterSpacing: "0.06em",
                }}>
                  YT
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
