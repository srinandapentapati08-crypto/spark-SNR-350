/**
 * LinuxWiFiAdapter
 * ─────────────────────────────────────────────────────────────────
 * Implements WiFiAdapter for Raspberry Pi / Linux via NetworkManager.
 *
 * Architecture:
 *   LinuxWiFiAdapter (this file — Chromium renderer process)
 *     ↓  fetch() over localhost
 *   pi/wifi-server.js (Node.js bridge — system service on Pi)
 *     ↓  execFile("nmcli", [...args])
 *   nmcli → NetworkManager
 *
 * Why an HTTP bridge instead of direct shell access:
 *   This code runs inside the Chromium renderer. Browser-context
 *   JavaScript has no access to child_process or the Linux filesystem.
 *   pi/wifi-server.js runs as a companion systemd service and executes
 *   nmcli on behalf of this adapter.
 *
 * Security:
 *   - Wi-Fi passwords are sent in POST body JSON, never in URLs.
 *   - Passwords are never stored or logged by this adapter.
 *   - The bridge server is bound to 127.0.0.1 only.
 *
 * Testability:
 *   The constructor accepts an optional `fetch` override so the adapter
 *   can be exercised in tests without a running Pi bridge server.
 *
 * NOT YET VALIDATED ON REAL PI HARDWARE — see PHASE-2-PI-COMPATIBILITY.md
 */

import type { WiFiAdapter, WiFiAdapterState, WiFiNetwork } from "./WiFiAdapter";

const BRIDGE_BASE = "http://127.0.0.1:4175/spark/wifi";

/** Timeout for all bridge requests. Scan can legitimately take ~10 s. */
const DEFAULT_TIMEOUT_MS   = 12_000;
const MUTATION_TIMEOUT_MS  =  8_000; // connect/disconnect/forget
const QUERY_TIMEOUT_MS     =  5_000; // state/saved

/** Poll interval for onStateChange. */
const STATE_POLL_MS = 3_000;

// ─── Types matching wifi-server.js response shapes ───────────────

interface StateResponse {
  adapterState: WiFiAdapterState;
  connectedNetwork: WiFiNetwork | null;
}

interface ScanResponse {
  networks: WiFiNetwork[];
}

interface MutationResponse {
  ok: boolean;
  connectedNetwork?: WiFiNetwork | null;
  error?: string;
}

// ─── LinuxWiFiAdapter ────────────────────────────────────────────

export class LinuxWiFiAdapter implements WiFiAdapter {
  readonly name = "LinuxWiFi";

  private _adapterState: WiFiAdapterState = "on";
  private _connectedNetwork: WiFiNetwork | null = null;
  private _stateListeners = new Set<() => void>();
  private _pollTimer: ReturnType<typeof setInterval> | null = null;
  private _subscriberCount = 0;

  /**
   * Injected fetch function. Defaults to global fetch.
   * Override in tests to avoid real HTTP calls.
   */
  private readonly _fetch: typeof fetch;

  constructor(fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)) {
    this._fetch = fetchImpl;
  }

  // ─── WiFiAdapter interface ──────────────────────────────────

  getAdapterState(): WiFiAdapterState {
    return this._adapterState;
  }

  async setPower(on: boolean): Promise<void> {
    const res = await this._post<MutationResponse>(
      "/power",
      { on },
      MUTATION_TIMEOUT_MS
    );
    if (!res.ok) throw new Error(res.error ?? "Failed to set Wi-Fi power");
    // Refresh state immediately after toggling power
    await this._refreshState();
  }

  async scan(): Promise<WiFiNetwork[]> {
    this._adapterState = "scanning";
    this._notifyStateChange();
    try {
      const res = await this._get<ScanResponse>("/scan", DEFAULT_TIMEOUT_MS);
      this._adapterState = "on";
      this._notifyStateChange();
      return res.networks ?? [];
    } catch (e) {
      this._adapterState = "on";
      this._notifyStateChange();
      throw e;
    }
  }

  async connect(ssid: string, password?: string): Promise<void> {
    this._adapterState = "connecting";
    this._notifyStateChange();
    try {
      // Password is sent in the request body — never in the URL.
      // The bridge passes it as a separate execFile argument to nmcli,
      // preventing shell injection regardless of password content.
      const body: Record<string, string> = { ssid };
      if (password !== undefined && password.length > 0) {
        body.password = password;
      }
      const res = await this._post<MutationResponse>(
        "/connect",
        body,
        MUTATION_TIMEOUT_MS
      );
      if (!res.ok) throw new Error(res.error ?? "Connection failed");
      this._connectedNetwork = res.connectedNetwork ?? null;
      this._adapterState = "on";
      this._notifyStateChange();
    } catch (e) {
      this._adapterState = "on";
      this._notifyStateChange();
      throw e;
    }
  }

  async disconnect(): Promise<void> {
    await this._post<MutationResponse>("/disconnect", {}, MUTATION_TIMEOUT_MS);
    this._connectedNetwork = null;
    this._adapterState = "on";
    this._notifyStateChange();
  }

  getConnectedNetwork(): WiFiNetwork | null {
    return this._connectedNetwork;
  }

  async getSavedNetworks(): Promise<WiFiNetwork[]> {
    try {
      const res = await this._get<ScanResponse>("/saved", QUERY_TIMEOUT_MS);
      return res.networks ?? [];
    } catch {
      // Bridge unavailable — return empty list, not an error
      return [];
    }
  }

  async forgetNetwork(ssid: string): Promise<void> {
    await this._post<MutationResponse>("/forget", { ssid }, MUTATION_TIMEOUT_MS);
    if (this._connectedNetwork?.ssid === ssid) {
      this._connectedNetwork = null;
      this._notifyStateChange();
    }
  }

  /**
   * Subscribe to state changes (adapter state or connected network).
   * Starts polling the bridge on first subscriber; stops on last unsubscribe.
   * Returns an unsubscribe function.
   */
  onStateChange(cb: () => void): () => void {
    this._stateListeners.add(cb);
    this._subscriberCount++;
    this._startPolling();

    return () => {
      this._stateListeners.delete(cb);
      this._subscriberCount--;
      if (this._subscriberCount <= 0) {
        this._subscriberCount = 0;
        this._stopPolling();
      }
    };
  }

  // ─── Internal helpers ─────────────────────────────────────

  private async _refreshState(): Promise<void> {
    try {
      const res = await this._get<StateResponse>("/state", QUERY_TIMEOUT_MS);
      const changed =
        res.adapterState !== this._adapterState ||
        res.connectedNetwork?.ssid !== this._connectedNetwork?.ssid;
      this._adapterState    = res.adapterState ?? "on";
      this._connectedNetwork = res.connectedNetwork ?? null;
      if (changed) this._notifyStateChange();
    } catch {
      // Bridge unreachable — keep last known state, do not crash
    }
  }

  private _startPolling(): void {
    if (this._pollTimer !== null) return;
    this._pollTimer = setInterval(() => {
      void this._refreshState();
    }, STATE_POLL_MS);
  }

  private _stopPolling(): void {
    if (this._pollTimer === null) return;
    clearInterval(this._pollTimer);
    this._pollTimer = null;
  }

  private _notifyStateChange(): void {
    for (const cb of this._stateListeners) {
      try { cb(); } catch { /* isolate listener failures */ }
    }
  }

  private async _get<T>(path: string, timeoutMs: number): Promise<T> {
    const res = await this._fetch(`${BRIDGE_BASE}${path}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Wi-Fi bridge responded ${res.status} for GET ${path}`);
    }
    return res.json() as Promise<T>;
  }

  private async _post<T>(
    path: string,
    body: Record<string, unknown>,
    timeoutMs: number
  ): Promise<T> {
    const res = await this._fetch(`${BRIDGE_BASE}${path}`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      // JSON.stringify is safe here — passwords are plain strings,
      // not vulnerable to JSON injection in this context.
      body:    JSON.stringify(body),
      signal:  AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({})) as { error?: string };
      throw new Error(json.error ?? `Wi-Fi bridge responded ${res.status} for POST ${path}`);
    }
    return res.json() as Promise<T>;
  }
}
