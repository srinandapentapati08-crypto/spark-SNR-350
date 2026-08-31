/**
 * VehicleService
 * ─────────────────────────────────────────────────────────────────
 * Single source of truth for all vehicle telemetry.
 *
 * HONESTY PRINCIPLE (ADR-011): Every field starts as null.
 * Values only populate when a real CAN/OBD/native bridge delivers
 * them (Build 0.3.0+). The dashboard NEVER shows invented numbers.
 *
 * UI contract: if a value is null → display "N/A".
 *
 * Demo mode: explicitly triggered developer action only.
 * connectDemo() delegates to MockVehicleProvider — simulation
 * logic never lives in this file and is never called at boot.
 * See MockVehicleProvider.ts for the simulation implementation.
 *
 * Pattern: useSyncExternalStore-compatible (subscribe + getState).
 */

import { eventBus } from "../core/eventBus";
import { MockVehicleProvider, DEMO_VEHICLE } from "./providers/MockVehicleProvider";

// ─── Telemetry types ─────────────────────────────────────────────

export type EngineStatus = "normal" | "warning" | "critical";
export type TyrePressureStatus = "normal" | "low" | "critical";
export type SideStandStatus = "up" | "down" | "unknown";
export type GearPosition = 0 | 1 | 2 | 3 | 4 | 5 | 6 | "N" | "unknown";

export interface VehicleState {
  // ── Connection ────────────────────────────────────────────────
  connected: boolean;
  /**
   * true only when demo/simulation mode is active.
   * UI must display a clear DEMO indicator when this is true.
   */
  isDemo: boolean;
  model: string | null;
  year: number | null;
  vin: string | null;

  // ── Fuel & Range ──────────────────────────────────────────────
  /** Fuel level 0–100 %. null until OBD connected. */
  fuelPercent: number | null;
  /** Estimated range in km. null until computed from fuel + consumption. */
  rangeKm: number | null;

  // ── Electrical ────────────────────────────────────────────────
  /** 12V battery voltage. null until OBD connected. */
  batteryVolts: number | null;

  // ── Odometer ─────────────────────────────────────────────────
  /** Total distance in km. null until OBD connected. */
  odometerKm: number | null;
  /** Distance since last service in km. null until computed. */
  distanceSinceServiceKm: number | null;

  // ── Tyres ─────────────────────────────────────────────────────
  /** Front tyre pressure in PSI. null until TPMS connected. */
  tyrePressureFront: number | null;
  /** Rear tyre pressure in PSI. null until TPMS connected. */
  tyrePressureRear: number | null;
  tyrePressureStatus: TyrePressureStatus | null;

  // ── Engine ────────────────────────────────────────────────────
  /** Engine coolant temperature °C. null until OBD connected. */
  engineTempC: number | null;
  engineStatus: EngineStatus | null;
  /** Current gear position. null until gear sensor connected. */
  gear: GearPosition | null;
  /** RPM. null until OBD connected. */
  rpm: number | null;

  // ── Safety ────────────────────────────────────────────────────
  /** Side stand position. null until sensor connected. */
  sideStand: SideStandStatus | null;

  // ── Service ───────────────────────────────────────────────────
  /** Next service due in km. null until service history loaded. */
  nextServiceKm: number | null;
  /** Next service due date ISO string. null until loaded. */
  nextServiceDate: string | null;

  // ── Metadata ─────────────────────────────────────────────────
  lastSyncedAt: number | null;
}

type Listener = () => void;

/** Fully null initial state — no invented values (ADR-011) */
const DISCONNECTED_STATE: VehicleState = {
  connected: false,
  isDemo: false,
  model: null,
  year: null,
  vin: null,
  fuelPercent: null,
  rangeKm: null,
  batteryVolts: null,
  odometerKm: null,
  distanceSinceServiceKm: null,
  tyrePressureFront: null,
  tyrePressureRear: null,
  tyrePressureStatus: null,
  engineTempC: null,
  engineStatus: null,
  gear: null,
  rpm: null,
  sideStand: null,
  nextServiceKm: null,
  nextServiceDate: null,
  lastSyncedAt: null,
};

class VehicleService {
  private listeners = new Set<Listener>();
  private state: VehicleState = { ...DISCONNECTED_STATE };
  private demoProvider: MockVehicleProvider | null = null;

  getState(): VehicleState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  /**
   * Initialize — does NOT connect any data source.
   * Vehicle data only arrives when a real OBD/CAN bridge calls
   * updateTelemetry() or connectBridge().
   * Real init (Build 0.3.0+): establish OBD-II WebSocket connection.
   */
  async initialize(): Promise<void> {
    // Intentional no-op: start fully disconnected per ADR-011.
  }

  /**
   * Called by the hardware bridge (OBD-II / CAN adapter) when
   * the vehicle is identified and connected.
   * This is the REAL production path — never sets isDemo.
   */
  connectBridge(model: string, year: number, vin?: string): void {
    this.state = {
      ...DISCONNECTED_STATE,
      connected: true,
      isDemo: false,
      model,
      year,
      vin: vin ?? null,
      lastSyncedAt: Date.now(),
    };
    this.notify();
    eventBus.emit("vehicle:connected", { model });
  }

  /**
   * Update a single telemetry field.
   * Called by the hardware bridge as new OBD PIDs arrive.
   */
  updateTelemetry<K extends keyof VehicleState>(key: K, value: VehicleState[K]): void {
    this.state = { ...this.state, [key]: value, lastSyncedAt: Date.now() };
    this.notify();
    eventBus.emit("vehicle:data-updated", { key, value });
  }

  /**
   * Update multiple fields in one batch (reduces render churn).
   */
  updateBatch(updates: Partial<VehicleState>): void {
    this.state = { ...this.state, ...updates, lastSyncedAt: Date.now() };
    this.notify();
  }

  disconnect(): void {
    this.stopDemo();
    this.state = { ...DISCONNECTED_STATE };
    this.notify();
    eventBus.emit("vehicle:disconnected");
  }

  /**
   * DEVELOPER ACTION ONLY — never called at boot or automatically.
   *
   * Starts demo/simulation mode via MockVehicleProvider.
   * Sets isDemo: true so the UI can display a clear DEMO indicator.
   * All values produced here are simulated, NOT real vehicle data.
   *
   * @see MockVehicleProvider for the simulation implementation.
   */
  connectDemo(): void {
    this.stopDemo();

    // Mark connected with isDemo flag — UI must show DEMO badge
    this.state = {
      ...DISCONNECTED_STATE,
      connected: true,
      isDemo: true,
      model: DEMO_VEHICLE.model,
      year: DEMO_VEHICLE.year,
      vin: DEMO_VEHICLE.vin,
      lastSyncedAt: Date.now(),
    };
    this.notify();
    eventBus.emit("vehicle:connected", { model: DEMO_VEHICLE.model });

    // Delegate simulation to MockVehicleProvider
    this.demoProvider = new MockVehicleProvider(
      (key, value) => {
        if (!this.state.isDemo) return; // Guard: only update while demo is active
        this.updateTelemetry(key, value);
      },
      (updates) => {
        if (!this.state.isDemo) return; // Guard: only update while demo is active
        this.updateBatch(updates);
      }
    );
    this.demoProvider.start();
  }

  private stopDemo(): void {
    if (this.demoProvider) {
      this.demoProvider.stop();
      this.demoProvider = null;
    }
  }
}

export const vehicleService = new VehicleService();

