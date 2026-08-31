import { SparkIcon } from "../../components/icons/SparkIcons";
import { SparkCard } from "../../components/cards/SparkCard";
import { useVehicle } from "../../hooks/useVehicle";

export function VehicleStatusCard() {
  const { state } = useVehicle();

  return (
    <SparkCard className="flex items-center gap-4">
      <div
        className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl"
        style={{
          background: state.connected ? "var(--spark-accent-muted)" : "var(--spark-surface-raised)",
          border: `1px solid ${state.connected ? "rgba(91,147,255,0.25)" : "var(--spark-border)"}`,
          transition: "background 300ms var(--spark-ease), border-color 300ms var(--spark-ease)",
        }}
      >
        <SparkIcon.Motorcycle
          size={22}
          color={state.connected ? "var(--spark-accent)" : "var(--spark-text-tertiary)"}
        />
      </div>
      <div className="flex-1 min-w-0">
        <h2
          className="text-base font-bold truncate"
          style={{ color: "var(--spark-text-primary)", fontFamily: "var(--spark-font-display)" }}
        >
          {state.model ?? "No vehicle connected"}
        </h2>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              background: state.connected ? "var(--spark-success)" : "var(--spark-text-tertiary)",
              boxShadow:  state.connected ? "0 0 4px var(--spark-success)" : "none",
            }}
          />
          <p className="text-xs" style={{ color: state.connected ? "var(--spark-success)" : "var(--spark-text-tertiary)" }}>
            {state.connected ? "Connected" : "Disconnected"}
          </p>
        </div>
        {state.lastSyncedAt && (
          <p className="text-[10px] mt-0.5" style={{ color: "var(--spark-text-tertiary)", opacity: 0.7 }}>
            Synced {Math.round((Date.now() - state.lastSyncedAt) / 1000)}s ago
          </p>
        )}
      </div>
    </SparkCard>
  );
}
