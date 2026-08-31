/**
 * Raspberry Pi Platform Adapter — SPARK OS
 * ─────────────────────────────────────────────────────────────────
 * Implements the PlatformCapabilities interfaces for the Raspberry Pi
 * production target (VITE_TARGET=pi).
 *
 * IMPORTANT — renderer-process constraint:
 *   This code runs inside the Chromium renderer process (not Node.js).
 *   There is no `fs` module available. All access to Linux system state
 *   is done via HTTP calls to companion local services running on the Pi.
 *
 * Phase 2.1 implements: PowerAdapter only.
 * All other adapters (Storage, Display, Network, GPS) are forwarded to
 * browserAdapter stubs until their Pi implementations are written.
 * Each stub is clearly labelled with the target implementation.
 *
 * See docs/PHASE-2-PI-COMPATIBILITY.md for the full adapter design.
 */

import type {
  PlatformCapabilities,
  PowerAdapter,
  PowerState,
} from "./types";

// Re-use browser implementations for everything not yet Pi-specific.
import { browserPlatform } from "./browserAdapter";

// Static import — Vite tree-shakes the class body when it is unreferenced.
// The new LinuxGpsAdapter() call below is guarded by import.meta.env so
// Vite eliminates it (and the class) from VITE_TARGET=browser builds.
import { LinuxGpsAdapter }     from "../services/providers/LinuxGpsAdapter";
import { LinuxDisplayAdapter } from "../services/providers/LinuxDisplayAdapter";

// ─── Power ──────────────────────────────────────────────────────
//
// The ignition state is determined by reading /run/spark-power-state,
// which is written by pi/scripts/ignition_watch.py (running as the
// spark-ignition.service systemd unit).
//
// Because this code runs in a Chromium renderer, it cannot access the
// filesystem directly. Instead it polls pi/power-server.js, a minimal
// Node.js HTTP bridge running on localhost:4174 that reads the status
// file and exposes it as a JSON endpoint.
//
// File format (/run/spark-power-state):
//   Plain text, one of:
//     "on"            — ignition is active, system running normally
//     "shutting-down" — ignition-off detected, clean shutdown in progress
//   Absence of the file means ignition_watch.py is not running — treated
//   as "unavailable" (safe unknown, not fabricated as on or off).
//
// Poll interval: 1000 ms — fast enough to catch the ~3 s debounce
// window in ignition_watch.py before shutdown -h now fires.

const POWER_STATE_URL = "http://127.0.0.1:4174/spark/power-state";
const POLL_INTERVAL_MS = 1000;

/**
 * Valid states returned by the power-state file.
 * "unavailable" is our own sentinel — not written by ignition_watch.py —
 * returned when the file is absent or the bridge server is unreachable.
 */
type RawPowerState = PowerState | "unavailable";

function isValidPowerState(s: string): s is PowerState {
  return s === "on" || s === "shutting-down" || s === "suspended";
}

/**
 * Fetch the current power state from the local bridge server.
 * Returns "unavailable" on any network or parse error — never throws.
 */
async function fetchPowerState(): Promise<RawPowerState> {
  try {
    const res = await fetch(POWER_STATE_URL, {
      // 800 ms timeout — must resolve well within the 1 s poll interval
      signal: AbortSignal.timeout(800),
    });
    if (!res.ok) return "unavailable";
    const json = (await res.json()) as { state?: string };
    const raw = json.state ?? "";
    return isValidPowerState(raw) ? raw : "unavailable";
  } catch {
    // Bridge server not running, network error, or timeout —
    // return safe unknown, never fabricate a state.
    return "unavailable";
  }
}

/**
 * Create a Pi PowerAdapter that polls /run/spark-power-state via
 * the local HTTP bridge.
 *
 * Exported as a factory function (not a module-level singleton) so that
 * the polling interval is only started when the adapter is actually
 * mounted by platform/index.ts, and so the adapter can be instantiated
 * with a custom poll function in tests without physical Pi hardware.
 *
 * @param pollFn - Override for testing. Defaults to fetchPowerState().
 */
export function createPiPowerAdapter(
  pollFn: () => Promise<RawPowerState> = fetchPowerState
): PowerAdapter {
  // Synchronously-readable current state.
  // Initialised to "on" — this is a safe boot default because:
  //   1. If ignition_watch.py is running, it writes "on" immediately.
  //   2. The first poll result will correct this within POLL_INTERVAL_MS.
  //   3. The only state we must never mis-report is "shutting-down";
  //      starting as "on" errs on the side of staying alive.
  let currentState: RawPowerState = "on";

  // All registered shutdown callbacks.
  const shutdownListeners = new Set<() => void>();

  // The active polling interval handle. null when no subscribers exist.
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  // Count of active onShutdownSignal subscriptions. Polling only
  // runs while at least one subscriber is registered.
  let subscriberCount = 0;

  function startPolling(): void {
    if (pollTimer !== null) return; // already running
    pollTimer = setInterval(async () => {
      const next = await pollFn();
      if (next === currentState) return; // no change — skip notify

      const prev = currentState;
      currentState = next;

      // Fire shutdown callbacks when transitioning INTO "shutting-down".
      // Do not fire on "unavailable" — absence of the bridge is not the
      // same as a confirmed ignition-off event.
      if (next === "shutting-down" && prev !== "shutting-down") {
        for (const cb of shutdownListeners) {
          try {
            cb();
          } catch (err) {
            // Isolate listener failures — one bad subscriber must not
            // prevent others from receiving the shutdown signal.
            console.error("[PiPowerAdapter] shutdown listener threw:", err);
          }
        }
      }
    }, POLL_INTERVAL_MS);
  }

  function stopPolling(): void {
    if (pollTimer === null) return;
    clearInterval(pollTimer);
    pollTimer = null;
  }

  return {
    /**
     * Register a callback to be invoked when the ignition-off / shutdown
     * signal is detected. Starts background polling on first subscriber;
     * stops polling when the last subscriber unsubscribes.
     *
     * Returns an unsubscribe function. Always call the returned function
     * on component / service unmount to prevent leaked intervals.
     */
    onShutdownSignal(cb: () => void): () => void {
      shutdownListeners.add(cb);
      subscriberCount++;
      startPolling();

      return () => {
        shutdownListeners.delete(cb);
        subscriberCount--;
        if (subscriberCount <= 0) {
          subscriberCount = 0; // guard against negative counts
          stopPolling();
        }
      };
    },

    /**
     * Synchronous read of the last-polled power state.
     * Returns "on" before the first poll resolves (safe boot default).
     * Returns "on" when the bridge is unreachable ("unavailable" is
     * mapped to "on" here because PowerState does not include "unavailable"
     * — we must never block the application on an uncertain state).
     */
    getState(): PowerState {
      if (currentState === "unavailable") return "on";
      return currentState;
    },
  };
}

// ─── Pi Platform Bundle ─────────────────────────────────────────
//
// Phase 2.1: PowerAdapter — Pi-specific
// Phase 2.4: GpsAdapter   — Pi-specific, guarded by import.meta.env
//
// LinuxGpsAdapter is imported statically above but only instantiated
// when VITE_TARGET=pi. Vite resolves this condition at build time and
// eliminates the constructor call and class body from browser bundles.

export const piPlatform: PlatformCapabilities = {
  storage: browserPlatform.storage,
  power:   createPiPowerAdapter(),
  display: (import.meta.env.VITE_TARGET as string) === "pi"
             ? new LinuxDisplayAdapter()
             : browserPlatform.display,
  network: browserPlatform.network,
  gps:     (import.meta.env.VITE_TARGET as string) === "pi"
             ? new LinuxGpsAdapter()
             : browserPlatform.gps,
  target:  "raspberry-pi",
};
