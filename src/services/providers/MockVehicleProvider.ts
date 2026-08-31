/**
 * MockVehicleProvider
 * ─────────────────────────────────────────────────────────────────
 * DEVELOPER / SIMULATION USE ONLY.
 *
 * Provides a realistic-looking OBD-II telemetry simulation for a
 * Royal Enfield Meteor 350. This is NOT real vehicle data.
 *
 * Architectural rules enforced here:
 * ✓ Never invoked automatically — caller must explicitly construct
 *   and start the provider.
 * ✓ Never returns values through the normal VehicleService boot path.
 * ✓ All values are clearly DEMO/SIMULATION — not real vehicle readings.
 * ✓ Real vehicle telemetry path (connectBridge / updateTelemetry)
 *   remains completely separate and null-initialised per ADR-011.
 *
 * Usage (developer action only):
 *   const provider = new MockVehicleProvider(onTelemetry, onDisconnect);
 *   provider.start();
 *   // later:
 *   provider.stop();
 *
 * The provided `onTelemetry` callback receives field updates that
 * VehicleService can relay to its own state — but only when demo
 * mode is active.
 */

import type { VehicleState, GearPosition } from "../VehicleService";

export type TelemetryCallback = <K extends keyof VehicleState>(
  key: K,
  value: VehicleState[K]
) => void;

export type BatchCallback = (updates: Partial<VehicleState>) => void;

/** Static identity / baseline for the Meteor 350 demo vehicle */
export const DEMO_VEHICLE = {
  model: "Royal Enfield Meteor 350",
  year: 2022,
  vin:  "ME3KA6C17RB000001",
} as const;

export class MockVehicleProvider {
  /** Human-readable label shown in the UI to identify demo mode */
  static readonly LABEL = "DEMO — SIMULATION (not real vehicle data)";

  private onTelemetry: TelemetryCallback;
  private onBatch: BatchCallback;
  private liveTimer: ReturnType<typeof setInterval> | null = null;
  private phaseTimers: ReturnType<typeof setTimeout>[] = [];
  private simTick = 0;

  constructor(onTelemetry: TelemetryCallback, onBatch: BatchCallback) {
    this.onTelemetry = onTelemetry;
    this.onBatch = onBatch;
  }

  /**
   * Start the simulation.
   * Phase 1 (200–1600 ms): static OBD-II PID responses arrive one by one,
   *   matching real OBD response timing.
   * Phase 2 (2000 ms+): live idle oscillation begins.
   */
  start(): void {
    this.stop(); // Ensure no stale timers
    this.simTick = 0;

    // Phase 1 — static telemetry arriving as individual OBD PIDs
    const schedule = (ms: number, fn: () => void) => {
      this.phaseTimers.push(setTimeout(fn, ms));
    };

    schedule(200,  () => this.onTelemetry("batteryVolts",           12.8));
    schedule(400,  () => this.onTelemetry("fuelPercent",            78));
    schedule(400,  () => this.onTelemetry("rangeKm",                286));
    schedule(600,  () => this.onTelemetry("odometerKm",             4821));
    schedule(800,  () => this.onTelemetry("tyrePressureFront",      29));
    schedule(800,  () => this.onTelemetry("tyrePressureRear",       33));
    schedule(800,  () => this.onTelemetry("tyrePressureStatus",     "normal"));
    schedule(1000, () => this.onTelemetry("engineTempC",            68));
    schedule(1000, () => this.onTelemetry("engineStatus",           "normal"));
    schedule(1200, () => this.onTelemetry("gear",                   "N"));
    schedule(1200, () => this.onTelemetry("rpm",                    950));
    schedule(1400, () => this.onTelemetry("sideStand",              "up"));
    schedule(1600, () => this.onTelemetry("nextServiceKm",          1000));
    schedule(1600, () => this.onTelemetry("distanceSinceServiceKm", 4000));

    // Phase 2 — live idle simulation
    schedule(2000, () => this.startLiveSimulation());
  }

  /** Stop all simulation timers. */
  stop(): void {
    this.phaseTimers.forEach(clearTimeout);
    this.phaseTimers = [];
    this.stopLiveSimulation();
  }

  private startLiveSimulation(): void {
    if (this.liveTimer) return;

    this.liveTimer = setInterval(() => {
      this.simTick++;
      const t = this.simTick;

      // RPM: idle oscillation 900–1100 rpm
      const rpm = Math.round(950 + Math.sin(t * 0.4) * 80 + Math.random() * 40);

      // Engine temp: warms from 68 °C → 82 °C over ~30 ticks, then holds
      // (batch update to reduce notify churn)
      const updates: Partial<VehicleState> = { rpm };

      // We don't have direct access to current engineTempC here, so we
      // send an incremental update only during warm-up ticks.
      if (t <= 30) {
        updates.engineTempC = parseFloat(Math.min(82, 68 + t * 0.47).toFixed(1));
      }

      // Battery: slight oscillation around 12.8 V
      updates.batteryVolts = parseFloat((12.8 + (Math.random() - 0.5) * 0.08).toFixed(2));

      // Every 12 ticks: simulate a gear change
      if (t % 12 === 0) {
        const gears: GearPosition[] = ["N", 1, 2, 1, "N"];
        updates.gear = gears[Math.floor(Math.random() * gears.length)];
      }

      this.onBatch(updates);
    }, 1500);
  }

  private stopLiveSimulation(): void {
    if (this.liveTimer) {
      clearInterval(this.liveTimer);
      this.liveTimer = null;
    }
  }
}
