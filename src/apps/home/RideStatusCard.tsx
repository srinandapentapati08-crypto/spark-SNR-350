import { SparkCard } from "../../components/cards/SparkCard";
import { SparkIcon } from "../../components/icons/SparkIcons";
import { useVehicle } from "../../hooks/useVehicle";

export function RideStatusCard() {
  const { state, connectDemo } = useVehicle();

  const allDataPresent =
    state.fuelPercent !== null &&
    state.tyrePressureStatus !== null &&
    state.engineStatus !== null &&
    state.batteryVolts !== null;

  const ready =
    state.connected &&
    allDataPresent &&
    state.tyrePressureStatus === "normal" &&
    state.engineStatus === "normal" &&
    (state.fuelPercent ?? 0) > 10;

  const statusColor = ready
    ? "var(--spark-success)"
    : state.connected
      ? "var(--spark-warning)"
      : "var(--spark-text-tertiary)";

  return (
    <SparkCard
      style={{
        minHeight:     "clamp(120px, 18svh, 160px)",
        display:       "flex",
        flexDirection: "column",
        alignItems:    "center",
        position:      "relative",
        overflow:      "hidden",
        padding:       "var(--spark-space-4) var(--spark-space-3)",
      }}
    >
      {state.connected && (
        <div aria-hidden style={{
          position: "absolute", bottom: -30, left: "50%", transform: "translateX(-50%)",
          width: 120, height: 120, borderRadius: "50%",
          background: statusColor, opacity: 0.05, filter: "blur(30px)",
          pointerEvents: "none", transition: "background 400ms var(--spark-ease)",
        }} />
      )}

      <p style={{
        fontSize: "var(--spark-text-2xs)", fontWeight: 700,
        textTransform: "uppercase", letterSpacing: "0.22em",
        color: "var(--spark-text-tertiary)", lineHeight: 1,
        marginBottom: "var(--spark-space-3)", width: "100%", textAlign: "center",
      }}>
        Ride Status
      </p>

      <div style={{ marginBottom: "var(--spark-space-3)" }}>
        <SparkIcon.Motorcycle
          size={36}
          color={state.connected ? "var(--spark-accent)" : "var(--spark-text-tertiary)"}
        />
      </div>

      {!state.connected ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--spark-space-3)", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--spark-space-2)" }}>
            <SparkIcon.WiFiOff size={12} color="var(--spark-text-tertiary)" />
            <span style={{ fontSize: "var(--spark-text-sm)", fontWeight: 500, color: "var(--spark-text-tertiary)", lineHeight: 1 }}>
              Not connected
            </span>
          </div>
          <button
            onClick={connectDemo}
            style={{
              padding: "var(--spark-space-2) var(--spark-space-4)",
              borderRadius: "var(--spark-r-full)",
              background: "transparent",
              border: "1.5px solid var(--spark-accent)",
              color: "var(--spark-accent)",
              fontSize: "var(--spark-text-base)",
              fontWeight: 600, cursor: "pointer",
              letterSpacing: "0.02em", lineHeight: 1.4,
              boxShadow: "0 0 10px rgba(91,147,255,0.2)",
              transition: "box-shadow 200ms var(--spark-ease), transform 130ms var(--spark-ease)",
              whiteSpace: "nowrap",
            }}
            onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.95)"; }}
            onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = "0 0 16px rgba(91,147,255,0.4)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; (e.currentTarget as HTMLElement).style.boxShadow = "0 0 10px rgba(91,147,255,0.2)"; }}
          >
            Connect Demo
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--spark-space-2)", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--spark-space-2)" }}>
            <span style={{
              width: 6, height: 6, borderRadius: "50%",
              background: statusColor, flexShrink: 0,
              animation: ready ? "spark-status-dot-pulse 2.4s ease-out infinite" : "none",
            }} />
            <span style={{
              fontSize: "var(--spark-text-base)", fontWeight: 700, lineHeight: 1,
              color: statusColor, transition: "color 300ms var(--spark-ease)",
            }}>
              {ready ? "Ready to Ride" : !allDataPresent ? "Awaiting Data" : "Check Required"}
            </span>
          </div>
          {state.model && (
            <p style={{ fontSize: "var(--spark-text-xs)", color: "var(--spark-text-tertiary)", lineHeight: 1, textAlign: "center" }}>
              {state.model}
            </p>
          )}
          {state.isDemo && (
            <p style={{ fontSize: "var(--spark-text-2xs)", color: "var(--spark-warning)", opacity: 0.75, lineHeight: 1, letterSpacing: "0.1em", textTransform: "uppercase" }}>
              DEMO
            </p>
          )}
          {state.lastSyncedAt && (
            <p style={{ fontSize: "var(--spark-text-2xs)", color: "var(--spark-text-tertiary)", opacity: 0.45, lineHeight: 1 }}>
              {Math.round((Date.now() - state.lastSyncedAt) / 1000)}s ago
            </p>
          )}
        </div>
      )}
    </SparkCard>
  );
}
