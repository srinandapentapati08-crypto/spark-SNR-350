function fmt(s: number) {
  const m   = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export function ProgressBar({ position, duration }: { position: number; duration: number }) {
  const pct = duration > 0 ? Math.min(1, position / duration) * 100 : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {/* Track */}
      <div
        role="progressbar"
        aria-valuenow={position}
        aria-valuemin={0}
        aria-valuemax={duration}
        style={{
          position:     "relative",
          height:       4,
          width:        "100%",
          borderRadius: "var(--spark-r-full)",
          background:   "var(--spark-surface-raised)",
          overflow:     "hidden",
        }}
      >
        {/* Fill */}
        <div
          style={{
            position:     "absolute",
            insetBlock:   0,
            left:         0,
            width:        `${pct}%`,
            borderRadius: "var(--spark-r-full)",
            background:   "linear-gradient(90deg, var(--spark-accent) 0%, var(--spark-accent-2) 100%)",
            boxShadow:    "0 0 6px rgba(91,147,255,0.4)",
            transition:   "width 0.5s linear",
          }}
        />
        {/* Playhead dot */}
        <div
          style={{
            position:     "absolute",
            top:          "50%",
            left:         `${pct}%`,
            transform:    "translate(-50%, -50%)",
            width:        10,
            height:       10,
            borderRadius: "50%",
            background:   "var(--spark-text-primary)",
            boxShadow:    "0 0 0 2px var(--spark-accent)",
            transition:   "left 0.5s linear",
            opacity:      pct > 0 ? 1 : 0,
          }}
        />
      </div>

      {/* Timestamps */}
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span style={{
          fontSize:   10,
          fontVariantNumeric: "tabular-nums",
          color:      "var(--spark-text-tertiary)",
          fontFamily: "var(--spark-font-mono)",
        }}>
          {fmt(position)}
        </span>
        <span style={{
          fontSize:   10,
          fontVariantNumeric: "tabular-nums",
          color:      "var(--spark-text-tertiary)",
          fontFamily: "var(--spark-font-mono)",
        }}>
          {fmt(duration)}
        </span>
      </div>
    </div>
  );
}
