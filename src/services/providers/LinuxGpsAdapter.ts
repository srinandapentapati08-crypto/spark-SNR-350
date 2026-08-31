/**
 * LinuxGpsAdapter
 * ─────────────────────────────────────────────────────────────────
 * Implements GpsAdapter for Raspberry Pi / Linux via gpsd.
 *
 * Architecture:
 *   LinuxGpsAdapter (this file — Chromium renderer process)
 *     ↓  fetch() over localhost every 1 s
 *   pi/gps-server.js (Node.js bridge — system service on Pi)
 *     ↓  persistent TCP connection to localhost:2947
 *   gpsd
 *     ↓  NMEA / UBX from physical GPS module
 *   GPS hardware (USB, serial, BT puck — gpsd abstracts all of these)
 *
 * This adapter is deliberately boring:
 *   - Poll bridge every POLL_MS
 *   - If available: call callbacks with GpsCoordinates
 *   - If unavailable/stale: do not call callbacks
 *   - getCoordinates() returns last known fix or null
 *
 * No gpsd protocol, no NMEA parsing, no device paths here.
 * All of that is in pi/gps-server.js.
 *
 * Testability:
 *   Constructor accepts an optional fetch override for testing
 *   without a running Pi bridge server.
 *
 * NOT YET VALIDATED ON REAL PI HARDWARE — see PHASE-2-PI-COMPATIBILITY.md
 */

import type { GpsAdapter, GpsCoordinates } from "../../platform/types";

const BRIDGE_URL  = "http://127.0.0.1:4177/spark/gps/location";
const POLL_MS     = 1_000;
const FETCH_TIMEOUT_MS = 900; // must resolve within one poll cycle

// ─── Bridge response shape ────────────────────────────────────────

interface GpsBridgeResponse {
  available: boolean;
  latitude:  number | null;
  longitude: number | null;
  accuracy:  number | null;
  heading:   number | null;
  speed:     number | null;   // m/s
  altitude:  number | null;
  timestamp: number | null;   // ms — from gpsd TPV.time or bridge Date.now()
  error?:    string;          // "unavailable" when gpsd unreachable
}

// ─── LinuxGpsAdapter ─────────────────────────────────────────────

export class LinuxGpsAdapter implements GpsAdapter {
  private _lastCoords: GpsCoordinates | null = null;
  private _listeners = new Set<(coords: GpsCoordinates) => void>();
  private _pollTimer: ReturnType<typeof setInterval> | null = null;
  private _subscriberCount = 0;

  private readonly _fetch: typeof fetch;

  constructor(fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)) {
    this._fetch = fetchImpl;
  }

  // ─── GpsAdapter interface ───────────────────────────────────

  getCoordinates(): GpsCoordinates | null {
    return this._lastCoords;
  }

  /**
   * Subscribe to location updates. Starts polling the bridge on the
   * first subscriber; stops when the last subscriber unsubscribes.
   * Returns an unsubscribe function.
   */
  onLocationChange(cb: (coords: GpsCoordinates) => void): () => void {
    this._listeners.add(cb);
    this._subscriberCount++;
    this._startPolling();

    return () => {
      this._listeners.delete(cb);
      this._subscriberCount--;
      if (this._subscriberCount <= 0) {
        this._subscriberCount = 0;
        this._stopPolling();
      }
    };
  }

  // ─── Internal ───────────────────────────────────────────────

  private _startPolling(): void {
    if (this._pollTimer !== null) return;
    this._pollTimer = setInterval(() => { void this._poll(); }, POLL_MS);
  }

  private _stopPolling(): void {
    if (this._pollTimer === null) return;
    clearInterval(this._pollTimer);
    this._pollTimer = null;
  }

  private async _poll(): Promise<void> {
    try {
      const res = await this._fetch(BRIDGE_URL, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) return; // bridge returned error — keep last coords, no callback

      const data = (await res.json()) as GpsBridgeResponse;

      // Bridge already suppresses stale fixes — if available is false, skip.
      if (!data.available) return;

      // Validate required numeric fields before using them
      if (
        typeof data.latitude  !== "number" ||
        typeof data.longitude !== "number" ||
        typeof data.accuracy  !== "number"
      ) return;

      const coords: GpsCoordinates = {
        latitude:  data.latitude,
        longitude: data.longitude,
        accuracy:  data.accuracy,
        heading:   typeof data.heading  === "number" ? data.heading  : null,
        speed:     typeof data.speed    === "number" ? data.speed    : null,
        altitude:  typeof data.altitude === "number" ? data.altitude : null,
        // Use bridge-supplied timestamp when valid; fall back to now
        timestamp: typeof data.timestamp === "number" && data.timestamp > 0
          ? data.timestamp
          : Date.now(),
      };

      this._lastCoords = coords;

      for (const cb of this._listeners) {
        try { cb(coords); } catch { /* isolate listener failures */ }
      }
    } catch {
      // Bridge unreachable or fetch timeout — do not clear lastCoords,
      // NavigationService stale watchdog will handle availability.
    }
  }
}
