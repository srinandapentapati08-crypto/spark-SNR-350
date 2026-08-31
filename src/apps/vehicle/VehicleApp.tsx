/**
 * VehicleApp — Detailed diagnostics view.
 * All values from VehicleService. Null → "N/A". No invented data.
 *
 * Demo mode: when state.isDemo is true, a clearly visible
 * "SIMULATION" banner is shown so developers always know they are
 * looking at fake data, never real telemetry (ADR-011).
 */

import { SparkIcon } from "../../components/icons/SparkIcons";
import { MetricCard } from "../../components/cards/MetricCard";
import { SparkCard } from "../../components/cards/SparkCard";
import { useVehicle } from "../../hooks/useVehicle";

export function VehicleApp() {
  const { state, connectDemo, disconnect } = useVehicle();

  // ── Disconnected state ─────────────────────────────────────────
  if (!state.connected) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 text-center px-6">
        <div
          className="flex h-16 w-16 items-center justify-center rounded-2xl"
          style={{
            background: "var(--spark-surface-raised)",
            border: "1px solid var(--spark-border)",
          }}
        >
          <SparkIcon.Motorcycle size={28} color="var(--spark-text-tertiary)" />
        </div>
        <div className="space-y-1">
          <p
            className="text-lg font-semibold"
            style={{
              color: "var(--spark-text-secondary)",
              fontFamily: "var(--spark-font-display)",
            }}
          >
            No vehicle connected
          </p>
          <p className="text-sm" style={{ color: "var(--spark-text-tertiary)" }}>
            OBD-II bridge required (Build 0.3.0+)
          </p>
        </div>
        <button
          onClick={connectDemo}
          className="rounded-[var(--spark-r-lg)] px-5 py-2.5 text-sm font-medium transition-all active:scale-95"
          style={{
            background: "var(--spark-accent-muted)",
            border: "1px solid var(--spark-border-focus)",
            color: "var(--spark-accent)",
          }}
        >
          Connect Demo Mode
        </button>
      </div>
    );
  }

  // ── Connected state ────────────────────────────────────────────
  return (
    <div className="space-y-4 pb-2">
      {/* DEMO / SIMULATION banner — visible whenever demo mode is active */}
      {state.isDemo && (
        <div
          className="flex items-center justify-center gap-2 rounded-[var(--spark-r-lg)] px-3 py-2"
          style={{
            background: "rgba(255, 160, 0, 0.12)",
            border: "1px solid rgba(255, 160, 0, 0.35)",
          }}
        >
          <SparkIcon.AlertTriangle size={13} color="var(--spark-warning)" />
          <span
            className="text-[11px] font-semibold tracking-[0.14em] uppercase"
            style={{ color: "var(--spark-warning)" }}
          >
            SIMULATION — not real vehicle data
          </span>
        </div>
      )}

      {/* Header card */}
      <SparkCard className="flex items-center gap-4">
        <div
          className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl"
          style={{
            background: "var(--spark-accent-muted)",
            border: "1px solid var(--spark-border-focus)",
          }}
        >
          <SparkIcon.Motorcycle size={22} color="var(--spark-accent)" />
        </div>
        <div className="flex-1 min-w-0">
          <h2
            className="text-lg font-bold truncate"
            style={{
              color: "var(--spark-text-primary)",
              fontFamily: "var(--spark-font-display)",
              letterSpacing: "-0.01em",
            }}
          >
            {state.model ?? "Unknown Model"}
          </h2>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: "var(--spark-success)", boxShadow: "0 0 4px var(--spark-success)" }}
            />
            <p className="text-xs" style={{ color: "var(--spark-success)" }}>Connected</p>
            {state.year && (
              <span className="text-xs" style={{ color: "var(--spark-text-tertiary)" }}>
                · {state.year}
              </span>
            )}
          </div>
        </div>
        {state.odometerKm !== null && (
          <div className="text-right flex-shrink-0">
            <p
              className="text-lg font-bold tabular-nums"
              style={{
                color: "var(--spark-text-primary)",
                fontFamily: "var(--spark-font-display)",
              }}
            >
              {state.odometerKm.toLocaleString("en-IN")}
            </p>
            <p className="text-[10px]" style={{ color: "var(--spark-text-tertiary)" }}>km total</p>
          </div>
        )}
      </SparkCard>

      {/* Primary metrics 2×2 */}
      <div className="grid grid-cols-2 gap-3">
        <MetricCard
          label="Fuel"
          value={state.fuelPercent !== null ? `${state.fuelPercent}` : null}
          unit="%"
          status={
            state.fuelPercent === null ? undefined :
            state.fuelPercent < 15    ? "critical" :
            state.fuelPercent < 30    ? "warning"  : "normal"
          }
          icon={<SparkIcon.Fuel size={14} />}
        />
        <MetricCard
          label="Range"
          value={state.rangeKm !== null ? `${state.rangeKm}` : null}
          unit="km"
          icon={<SparkIcon.Range size={14} />}
        />
        <MetricCard
          label="Battery"
          value={state.batteryVolts !== null ? state.batteryVolts.toFixed(1) : null}
          unit="V"
          icon={<SparkIcon.Battery size={14} />}
        />
        <MetricCard
          label="Engine"
          value={state.engineTempC !== null ? `${state.engineTempC}` : null}
          unit="°C"
          status={
            state.engineStatus === "critical" ? "critical" :
            state.engineStatus === "warning"  ? "warning"  :
            state.engineStatus === "normal"   ? "normal"   : undefined
          }
          icon={<SparkIcon.Temperature size={14} />}
        />
      </div>

      {/* Gear + RPM */}
      <div className="grid grid-cols-2 gap-3">
        <MetricCard
          label="Gear"
          value={state.gear !== null ? String(state.gear) : null}
          icon={<SparkIcon.Gear size={14} />}
        />
        <MetricCard
          label="RPM"
          value={state.rpm !== null ? state.rpm.toLocaleString() : null}
          icon={<SparkIcon.Activity size={14} />}
        />
      </div>

      {/* Tyre pressures */}
      <SparkCard>
        <h3
          className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em]"
          style={{ color: "var(--spark-text-tertiary)" }}
        >
          Tyre Pressure
        </h3>
        <div className="grid grid-cols-2 gap-4">
          {(["Front", "Rear"] as const).map((axle) => {
            const val = axle === "Front" ? state.tyrePressureFront : state.tyrePressureRear;
            return (
              <div key={axle}>
                <p className="text-[10px] uppercase tracking-[0.12em]" style={{ color: "var(--spark-text-tertiary)" }}>
                  {axle}
                </p>
                <div className="flex items-baseline gap-1 mt-1">
                  <span
                    className="text-2xl font-bold tabular-nums"
                    style={{
                      color: val !== null ? "var(--spark-text-primary)" : "var(--spark-text-tertiary)",
                      fontFamily: "var(--spark-font-display)",
                    }}
                  >
                    {val !== null ? val : "N/A"}
                  </span>
                  {val !== null && (
                    <span className="text-xs" style={{ color: "var(--spark-text-tertiary)" }}>psi</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SparkCard>

      {/* Service */}
      {(state.nextServiceKm !== null || state.distanceSinceServiceKm !== null) && (
        <SparkCard>
          <h3
            className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em]"
            style={{ color: "var(--spark-text-tertiary)" }}
          >
            Service
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--spark-text-tertiary)" }}>
                Since Last
              </p>
              <p
                className="text-xl font-bold tabular-nums mt-1"
                style={{ color: "var(--spark-text-primary)", fontFamily: "var(--spark-font-display)" }}
              >
                {state.distanceSinceServiceKm !== null
                  ? `${state.distanceSinceServiceKm.toLocaleString("en-IN")}`
                  : "N/A"}
                {state.distanceSinceServiceKm !== null && (
                  <span className="text-xs font-medium ml-1" style={{ color: "var(--spark-text-tertiary)" }}>km</span>
                )}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--spark-text-tertiary)" }}>
                Due In
              </p>
              <p
                className="text-xl font-bold tabular-nums mt-1"
                style={{
                  color: state.nextServiceKm !== null && state.nextServiceKm < 200
                    ? "var(--spark-warning)"
                    : "var(--spark-text-primary)",
                  fontFamily: "var(--spark-font-display)",
                }}
              >
                {state.nextServiceKm !== null ? `${state.nextServiceKm.toLocaleString("en-IN")}` : "N/A"}
                {state.nextServiceKm !== null && (
                  <span className="text-xs font-medium ml-1" style={{ color: "var(--spark-text-tertiary)" }}>km</span>
                )}
              </p>
            </div>
          </div>
        </SparkCard>
      )}

      {/* Developer disconnect — visible in demo mode only */}
      {state.isDemo && (
        <div className="flex justify-center pt-1">
          <button
            onClick={disconnect}
            className="text-xs px-4 py-2 rounded-full transition-all active:scale-95"
            style={{
              background: "var(--spark-surface-raised)",
              border: "1px solid var(--spark-border)",
              color: "var(--spark-text-tertiary)",
            }}
          >
            Disconnect Demo
          </button>
        </div>
      )}
    </div>
  );
}
