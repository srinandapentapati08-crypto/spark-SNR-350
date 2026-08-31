/**
 * HomeApp — Ride Readiness Dashboard
 * ─────────────────────────────────────────────────────────────────
 * The Home screen answers one question: "Am I ready to ride?"
 * It is NOT an app launcher. The dock handles navigation.
 *
 * Layout:
 *   ┌─────────────────────────────────┐
 *   │  Greeting + Date                │
 *   ├──────────────┬──────────────────┤
 *   │  Weather     │  Ride Status     │
 *   ├──────────────┴──────────────────┤
 *   │  Vehicle Metrics (2×2 grid)     │
 *   ├─────────────────────────────────┤
 *   │  Quick Access (3 tiles)         │
 *   └─────────────────────────────────┘
 */

import { GreetingCard } from "./GreetingCard";
import { WeatherCard } from "./WeatherCard";
import { RideStatusCard } from "./RideStatusCard";
import { HomeVehicleMetrics } from "./HomeVehicleMetrics";
import { QuickActions } from "./QuickActions";

export function HomeApp() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--spark-space-3)", paddingBottom: "var(--spark-space-2)" }}>
      <GreetingCard />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--spark-space-3)" }}>
        <WeatherCard />
        <RideStatusCard />
      </div>
      <HomeVehicleMetrics />
      <QuickActions />
    </div>
  );
}
