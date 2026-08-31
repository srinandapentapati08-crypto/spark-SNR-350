/**
 * HomeVehicleMetrics
 * Compact 2×2 grid of the most safety-critical vehicle metrics.
 * All values from VehicleService. Null → "N/A". No invented numbers.
 */

import { SparkIcon } from "../../components/icons/SparkIcons";
import { MetricCard } from "../../components/cards/MetricCard";
import { useVehicle } from "../../hooks/useVehicle";

export function HomeVehicleMetrics() {
  const { state } = useVehicle();

  if (!state.connected) return null;

  const fuelStatus =
    state.fuelPercent === null   ? undefined :
    state.fuelPercent < 15       ? "critical" :
    state.fuelPercent < 30       ? "warning"  : "normal";

  const tyreStatus =
    state.tyrePressureStatus === "critical" ? "critical" :
    state.tyrePressureStatus === "low"      ? "warning"  :
    state.tyrePressureStatus === "normal"   ? "normal"   : undefined;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--spark-space-2)" }}>
      <MetricCard label="Fuel"    value={state.fuelPercent !== null ? `${state.fuelPercent}` : null} unit="%" status={fuelStatus} icon={<SparkIcon.Fuel size={12} />} compact />
      <MetricCard label="Range"   value={state.rangeKm !== null ? `${state.rangeKm}` : null} unit="km" icon={<SparkIcon.Range size={12} />} compact />
      <MetricCard label="Battery" value={state.batteryVolts !== null ? state.batteryVolts.toFixed(1) : null} unit="V" icon={<SparkIcon.Battery size={12} />} compact />
      <MetricCard label="Tyres"   value={state.tyrePressureStatus !== null ? state.tyrePressureStatus.charAt(0).toUpperCase() + state.tyrePressureStatus.slice(1) : null} status={tyreStatus} icon={<SparkIcon.Tyre size={12} />} compact />
    </div>
  );
}
