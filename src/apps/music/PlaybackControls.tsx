import { useState } from "react";
import { SparkIcon } from "../../components/icons/SparkIcons";
import { useMusic } from "../../hooks/useMusic";

function SecondaryBtn({ children, onClick, disabled, ariaLabel }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; ariaLabel: string;
}) {
  const [pressed, setPressed] = useState(false);
  const size = "clamp(40px, 7svh, 56px)";
  return (
    <button
      onClick={onClick} disabled={disabled} aria-label={ariaLabel}
      onMouseDown={() => setPressed(true)} onMouseUp={() => setPressed(false)}
      onMouseLeave={() => setPressed(false)} onTouchStart={() => setPressed(true)} onTouchEnd={() => setPressed(false)}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: size, height: size, borderRadius: "50%",
        background: "var(--spark-surface-raised)", border: "1px solid var(--spark-border)",
        color: "var(--spark-text-primary)", boxShadow: "var(--spark-shadow-sm)",
        flexShrink: 0, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.25 : 1,
        transform: pressed ? "scale(0.88)" : "scale(1)",
        transition: "transform 150ms var(--spark-ease), opacity 150ms var(--spark-ease)",
      }}
    >
      {children}
    </button>
  );
}

function PlayBtn({ isPlaying, loading, disabled, onClick }: {
  isPlaying: boolean; loading: boolean; disabled: boolean; onClick: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  const size = "clamp(56px, 10svh, 72px)";
  return (
    <button
      onClick={onClick} disabled={disabled} aria-label={isPlaying ? "Pause" : "Play"}
      onMouseDown={() => setPressed(true)} onMouseUp={() => setPressed(false)}
      onMouseLeave={() => setPressed(false)} onTouchStart={() => setPressed(true)} onTouchEnd={() => setPressed(false)}
      style={{
        position: "relative", display: "flex", alignItems: "center", justifyContent: "center",
        width: size, height: size, borderRadius: "50%",
        background: disabled ? "var(--spark-surface-raised)" : "linear-gradient(145deg, #5b93ff 0%, #4a7fe8 100%)",
        border: "none", color: "#fff", flexShrink: 0,
        cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.35 : 1,
        transform: pressed ? "scale(0.90)" : "scale(1)",
        transition: "transform 150ms var(--spark-ease), box-shadow 300ms var(--spark-ease)",
        boxShadow: disabled ? "none" : isPlaying
          ? "0 0 0 6px rgba(91,147,255,0.18), 0 8px 24px rgba(91,147,255,0.4)"
          : "0 6px 20px rgba(91,147,255,0.35)",
      }}
    >
      {isPlaying && !loading && (
        <span aria-hidden style={{
          position: "absolute", inset: -6, borderRadius: "50%",
          border: "1.5px solid rgba(91,147,255,0.3)",
          animation: "spark-pulse-glow 2.5s ease-in-out infinite",
          pointerEvents: "none",
        }} />
      )}
      {loading ? (
        <div style={{
          width: 22, height: 22, borderRadius: "50%",
          border: "2.5px solid rgba(255,255,255,0.25)",
          borderTopColor: "#fff", animation: "spark-spin-cw 700ms linear infinite",
        }} />
      ) : isPlaying ? (
        <SparkIcon.Pause size={26} color="#fff" />
      ) : (
        <div style={{ marginLeft: 3 }}><SparkIcon.Play size={26} color="#fff" /></div>
      )}
    </button>
  );
}

// ─── PlaybackControls ─────────────────────────────────────────────

export function PlaybackControls() {
  const { state, toggle } = useMusic();
  const canPlay   = state.status !== "offline" && state.status !== "uninitialized";
  const isPlaying = state.status === "playing";
  const loading   = state.status === "loading";

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "var(--spark-space-5)" }}>
      <SecondaryBtn ariaLabel="Previous" disabled={!canPlay}>
        <SparkIcon.SkipBack size={20} color="currentColor" />
      </SecondaryBtn>
      <PlayBtn isPlaying={isPlaying} loading={loading} disabled={!canPlay} onClick={toggle} />
      <SecondaryBtn ariaLabel="Next" disabled={!canPlay}>
        <SparkIcon.SkipForward size={20} color="currentColor" />
      </SecondaryBtn>
    </div>
  );
}
