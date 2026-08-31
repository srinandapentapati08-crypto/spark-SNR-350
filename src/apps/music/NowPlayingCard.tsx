import { SparkIcon } from "../../components/icons/SparkIcons";
import { useMusic } from "../../hooks/useMusic";

export function NowPlayingCard() {
  const { state } = useMusic();
  const track  = state.currentTrack;
  const active = state.status === "playing" || state.status === "paused";
  const isPlaying = state.status === "playing";

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--spark-space-4)", textAlign: "center" }}>
      {/* Album art */}
      <div
        style={{
          position:     "relative",
          width:        "clamp(120px, 28svh, 180px)",
          height:       "clamp(120px, 28svh, 180px)",
          borderRadius: "var(--spark-r-lg)",
          background:   "var(--spark-surface-raised)",
          border:       `1px solid ${active ? "rgba(91,147,255,0.2)" : "var(--spark-border)"}`,
          overflow:     "hidden",
          boxShadow:    isPlaying
            ? "0 16px 48px rgba(0,0,0,0.6), 0 0 32px rgba(91,147,255,0.18)"
            : active ? "0 12px 32px rgba(0,0,0,0.5)" : "var(--spark-shadow-md)",
          transform:    isPlaying ? "scale(1.02)" : "scale(1)",
          transition:   "box-shadow 500ms var(--spark-ease), transform 500ms var(--spark-ease), border-color 400ms var(--spark-ease)",
          flexShrink:   0,
        }}
      >
        {track?.artworkUrl ? (
          <img src={track.artworkUrl} alt={track.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <div style={{
            width: "100%", height: "100%",
            display: "flex", alignItems: "center", justifyContent: "center",
            flexDirection: "column", gap: 8,
            background: "linear-gradient(145deg, var(--spark-graphite-2) 0%, var(--spark-slate) 100%)",
          }}>
            <div aria-hidden style={{ position: "relative", width: 64, height: 64 }}>
              {[1, 0.6, 0.3].map((opacity, i) => (
                <div key={i} style={{
                  position: "absolute", inset: `${i * 12}px`, borderRadius: "50%",
                  border: "1.5px solid var(--spark-accent)",
                  opacity: opacity * (active ? 1 : 0.4),
                  transition: "opacity 400ms var(--spark-ease)",
                }} />
              ))}
              <div style={{
                position: "absolute", inset: "50%", transform: "translate(-50%,-50%)",
                width: 10, height: 10, borderRadius: "50%",
                background: "var(--spark-accent)", opacity: active ? 1 : 0.4,
              }} />
            </div>
          </div>
        )}
        {isPlaying && (
          <div aria-hidden style={{
            position: "absolute", inset: 0, borderRadius: "var(--spark-r-lg)",
            border: "1px solid rgba(91,147,255,0.3)",
            animation: "spark-pulse-glow 2.5s ease-in-out infinite",
            pointerEvents: "none",
          }} />
        )}
      </div>

      {/* Track info */}
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--spark-space-1)", width: "100%", maxWidth: 280 }}>
        <h2 style={{
          fontSize: "clamp(14px, 2.4vw, 20px)", fontWeight: 700, lineHeight: 1.2,
          color: "var(--spark-text-primary)", fontFamily: "var(--spark-font-display)",
          letterSpacing: "-0.01em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
        }}>
          {active && track ? track.title : "Nothing Playing"}
        </h2>
        <p style={{ fontSize: "var(--spark-text-sm)", color: "var(--spark-text-secondary)", lineHeight: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {active && track ? track.artist : "Search or connect Bluetooth"}
        </p>
        {active && track?.album && (
          <p style={{ fontSize: "var(--spark-text-xs)", color: "var(--spark-text-tertiary)", lineHeight: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {track.album}
          </p>
        )}
        <div style={{
          alignSelf: "center", marginTop: "var(--spark-space-1)",
          display: "inline-flex", alignItems: "center", gap: 4,
          padding: "2px 8px", borderRadius: "var(--spark-r-full)",
          background: "var(--spark-surface-raised)", border: "1px solid var(--spark-border)",
        }}>
          <SparkIcon.Music size={9} color="var(--spark-text-tertiary)" />
          <span style={{ fontSize: "var(--spark-text-2xs)", color: "var(--spark-text-tertiary)", letterSpacing: "0.06em" }}>
            {state.providerName}
          </span>
        </div>
      </div>
    </div>
  );
}
