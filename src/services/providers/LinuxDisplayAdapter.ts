/**
 * LinuxDisplayAdapter
 * ─────────────────────────────────────────────────────────────────
 * Implements DisplayAdapter for Raspberry Pi / Linux.
 *
 * Architecture:
 *   LinuxDisplayAdapter (this file — Chromium renderer process)
 *     ↓  fetch() over localhost
 *   pi/display-server.js (Node.js bridge — system service on Pi)
 *     ↓  readFileSync / writeFileSync
 *   /sys/class/backlight/<device>/brightness
 *     ↓
 *   Display hardware backlight (if available)
 *
 * Hardware independence:
 *   The bridge discovers the backlight device at startup — no device
 *   name is hardcoded here or in the bridge. If no backlight device
 *   is available (e.g. HDMI display), all methods degrade gracefully:
 *   getBrightness() returns 1 (full), setBrightness() and wake()
 *   are no-ops with no error thrown.
 *
 * Synchronous contract compliance:
 *   DisplayAdapter.getBrightness() must be synchronous.
 *   This adapter caches the last known value and returns it
 *   synchronously. The cache is refreshed asynchronously in the
 *   background. On first call before any response, returns 1 (safe
 *   default — better to assume full brightness than black screen).
 *
 * wake():
 *   Not implemented in Phase 2.5. The Linux backlight interface
 *   controls brightness but not DPMS wake signalling. Wake requires
 *   either xdpyinfo/xset (X11) or a wlr-randr/wlopm call (Wayland).
 *   Since SPARK runs in cage (Wayland), wake() is a documented
 *   no-op until Phase 2.6 hardware bring-up determines the correct
 *   mechanism.
 *
 * Testability:
 *   Constructor accepts an optional fetch override for testing
 *   without a running Pi bridge server.
 *
 * NOT YET VALIDATED ON REAL PI HARDWARE — see PHASE-2-PI-COMPATIBILITY.md
 */

import type { DisplayAdapter } from "../../platform/types";

const BRIDGE_BASE       = "http://127.0.0.1:4178/spark/display";
const QUERY_TIMEOUT_MS  =  3_000;
const SET_TIMEOUT_MS    =  3_000;

// ─── Bridge response shapes ───────────────────────────────────────

interface StateResponse {
  available:   boolean;
  level?:      number;   // 0.0–1.0
  deviceName?: string;
  error?:      string;
}

interface SetResponse {
  ok:     boolean;
  level?: number;
  error?: string;
}

// ─── LinuxDisplayAdapter ─────────────────────────────────────────

export class LinuxDisplayAdapter implements DisplayAdapter {
  /** Last known brightness level 0–1. Starts at 1 (safe default). */
  private _cachedLevel = 1;

  /** Injected fetch — override in tests. */
  private readonly _fetch: typeof fetch;

  constructor(fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)) {
    this._fetch = fetchImpl;
    // Prime the cache asynchronously — don't block construction
    void this._syncState();
  }

  // ─── DisplayAdapter interface ───────────────────────────────

  /**
   * Returns the last known brightness level (0.0–1.0).
   * Synchronous — returns cached value.
   * Returns 1 when no backlight device is available (safe default).
   */
  getBrightness(): number {
    return this._cachedLevel;
  }

  /**
   * Set display brightness (0.0–1.0).
   * Fires-and-forgets the bridge request — does not block the caller.
   * Updates the local cache optimistically; corrects from bridge response.
   * No-op (silent) when no backlight device is available.
   */
  setBrightness(level: number): void {
    // Clamp and validate before sending — never send out-of-range values
    if (!Number.isFinite(level)) return;
    const clamped = Math.min(1, Math.max(0, level));

    // Optimistic local update
    this._cachedLevel = clamped;

    // Fire-and-forget — bridge request runs asynchronously
    void this._post("/brightness", { level: clamped });
  }

  /**
   * Wake the display from sleep.
   * Not implemented in Phase 2.5 — requires DPMS/Wayland wake signalling
   * which depends on display hardware selection (Phase 2.6).
   * Documents as a no-op rather than silently doing nothing.
   */
  wake(): void {
    // Phase 2.5: no-op.
    // Phase 2.6+: implement via wlopm --on or equivalent Wayland mechanism
    // once the display hardware and compositor configuration are validated.
  }

  // ─── Internal helpers ────────────────────────────────────────

  /**
   * Fetch current state from bridge and update the cache.
   * Called once at construction to prime the cache.
   * Never throws — failure is silently tolerated.
   */
  private async _syncState(): Promise<void> {
    try {
      const res = await this._fetch(`${BRIDGE_BASE}/state`, {
        signal: AbortSignal.timeout(QUERY_TIMEOUT_MS),
      });
      if (!res.ok) return;
      const data = (await res.json()) as StateResponse;
      if (data.available && typeof data.level === "number") {
        this._cachedLevel = Math.min(1, Math.max(0, data.level));
      }
    } catch {
      // Bridge not running or timeout — keep defaults, don't crash
    }
  }

  /**
   * POST to the bridge. Updates cache from response.
   * Never throws — failures are silently tolerated.
   */
  private async _post(path: string, body: Record<string, unknown>): Promise<void> {
    try {
      const res = await this._fetch(`${BRIDGE_BASE}${path}`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(body),
        signal:  AbortSignal.timeout(SET_TIMEOUT_MS),
      });
      if (!res.ok) return;
      const data = (await res.json()) as SetResponse;
      if (data.ok && typeof data.level === "number") {
        this._cachedLevel = Math.min(1, Math.max(0, data.level));
      }
    } catch {
      // Bridge not running or timeout — optimistic cache value remains
    }
  }
}
