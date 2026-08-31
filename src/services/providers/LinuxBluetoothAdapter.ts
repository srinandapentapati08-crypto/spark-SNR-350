/**
 * LinuxBluetoothAdapter
 * ─────────────────────────────────────────────────────────────────
 * Implements BluetoothAdapter for Raspberry Pi / Linux via BlueZ.
 *
 * Architecture:
 *   LinuxBluetoothAdapter (this file — Chromium renderer process)
 *     ↓  fetch() over localhost
 *   pi/bluetooth-server.js (Node.js bridge — system service on Pi)
 *     ↓  execFile("bluetoothctl", [...args])
 *   bluetoothctl → BlueZ
 *
 * Why an HTTP bridge:
 *   This code runs inside the Chromium renderer. Browser-context
 *   JavaScript cannot execute shell commands or access D-Bus.
 *   pi/bluetooth-server.js runs as a companion systemd service.
 *
 * What this implements (matches the BluetoothAdapter contract exactly):
 *   ✅ Adapter power on/off
 *   ✅ Device discovery (scan start/stop with poll-based results)
 *   ✅ Pairing
 *   ✅ Unpairing
 *   ✅ Connect / Disconnect
 *   ✅ List paired devices
 *   ✅ List connected devices
 *   ✅ State change notifications (polling)
 *
 * What this does NOT implement (beyond the current contract):
 *   ✗ A2DP audio routing — requires PipeWire/PulseAudio configuration
 *   ✗ HFP/HSP phone calls
 *   ✗ AVRCP media control
 *   ✗ Bluetooth tethering
 *
 * Security:
 *   - Device addresses validated as strict MAC format before sending.
 *   - No credentials are logged.
 *   - Bridge is bound to 127.0.0.1 only.
 *
 * Testability:
 *   Constructor accepts an optional fetch override for testing without
 *   Pi hardware or a running bridge server.
 *
 * NOT YET VALIDATED ON REAL PI HARDWARE — see PHASE-2-PI-COMPATIBILITY.md
 */

import type { BluetoothAdapter, BtAdapterState, BtDevice } from "./BluetoothAdapter";

const BRIDGE_BASE = "http://127.0.0.1:4176/spark/bt";

/** Timeouts per operation category. */
const QUERY_TIMEOUT_MS    =  5_000;
const MUTATION_TIMEOUT_MS = 15_000; // pair/connect can take 12 s on real hardware
const SCAN_POLL_MS        =  2_000; // how often to poll for new scan results

// ─── Response shapes matching bluetooth-server.js ────────────────

interface StateResponse   { adapterState: BtAdapterState }
interface DevicesResponse { devices: BtDevice[] }
interface MutationOk      { ok: boolean; error?: string }
interface ScanResponse    { scanning: boolean; devices: BtDevice[] }

// ─── MAC validation (client-side guard, mirror of server-side) ───

const MAC_RE = /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/;

function assertValidMac(address: string): void {
  if (!MAC_RE.test(address)) {
    throw new Error(`Invalid Bluetooth address: ${address}`);
  }
}

// ─── LinuxBluetoothAdapter ───────────────────────────────────────

export class LinuxBluetoothAdapter implements BluetoothAdapter {
  readonly name = "LinuxBluetooth";

  // Synchronously-readable cached state
  private _adapterState: BtAdapterState = "on";
  private _connectedDevices: BtDevice[] = [];

  // Scan state
  private _scanCallback: ((device: BtDevice) => void) | null = null;
  private _scanPollTimer: ReturnType<typeof setInterval> | null = null;
  private _seenAddresses = new Set<string>();

  // State-change polling
  private _stateListeners = new Set<() => void>();
  private _statePollTimer: ReturnType<typeof setInterval> | null = null;
  private _subscriberCount = 0;

  /** Injected fetch — override in tests. */
  private readonly _fetch: typeof fetch;

  constructor(fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)) {
    this._fetch = fetchImpl;
  }

  // ─── BluetoothAdapter interface ────────────────────────────

  getAdapterState(): BtAdapterState {
    return this._adapterState;
  }

  async setPower(on: boolean): Promise<void> {
    await this._post<MutationOk>("/power", { on }, MUTATION_TIMEOUT_MS);
    await this._refreshState();
  }

  /**
   * Start device discovery.
   * Sends scan/start to the bridge, then polls scan/results every
   * SCAN_POLL_MS and calls onDeviceFound for each newly seen device.
   * Returns an unsubscribe function that stops the scan.
   */
  startScan(onDeviceFound: (device: BtDevice) => void): () => void {
    // Cancel any existing scan first
    this._stopScanPoll();

    this._scanCallback  = onDeviceFound;
    this._seenAddresses = new Set();
    this._adapterState  = "scanning";
    this._notifyStateChange();

    // Fire-and-forget the start request — errors are non-fatal
    void this._post<MutationOk>("/scan/start", {}, MUTATION_TIMEOUT_MS).catch(() => {});

    // Poll for results
    this._scanPollTimer = setInterval(async () => {
      try {
        const res = await this._get<ScanResponse>("/scan/results", QUERY_TIMEOUT_MS);
        for (const device of res.devices ?? []) {
          if (!this._seenAddresses.has(device.address)) {
            this._seenAddresses.add(device.address);
            try { this._scanCallback?.(device); } catch { /* isolate */ }
          }
        }
        // Update adapter state if scanning stopped server-side
        if (!res.scanning && this._adapterState === "scanning") {
          this._adapterState = "on";
          this._notifyStateChange();
          this._stopScanPoll();
        }
      } catch {
        // Bridge unreachable — keep scanning state, retry on next tick
      }
    }, SCAN_POLL_MS);

    // Return the stop function
    return () => { this._doStopScan(); };
  }

  stopScan(): void {
    this._doStopScan();
  }

  async pair(address: string): Promise<void> {
    assertValidMac(address);
    await this._post<MutationOk>("/pair", { address }, MUTATION_TIMEOUT_MS);
  }

  async unpair(address: string): Promise<void> {
    assertValidMac(address);
    await this._post<MutationOk>("/unpair", { address }, MUTATION_TIMEOUT_MS);
    // Remove from connected cache immediately
    this._connectedDevices = this._connectedDevices.filter(
      (d) => d.address !== address
    );
    this._notifyStateChange();
  }

  async connect(address: string): Promise<void> {
    assertValidMac(address);
    await this._post<MutationOk>("/connect", { address }, MUTATION_TIMEOUT_MS);
    await this._refreshConnected();
  }

  async disconnect(address: string): Promise<void> {
    assertValidMac(address);
    await this._post<MutationOk>("/disconnect", { address }, MUTATION_TIMEOUT_MS);
    this._connectedDevices = this._connectedDevices.filter(
      (d) => d.address !== address
    );
    this._notifyStateChange();
  }

  async getPairedDevices(): Promise<BtDevice[]> {
    try {
      const res = await this._get<DevicesResponse>("/paired", QUERY_TIMEOUT_MS);
      return res.devices ?? [];
    } catch {
      return [];
    }
  }

  getConnectedDevices(): BtDevice[] {
    return this._connectedDevices;
  }

  /**
   * Subscribe to adapter/device state changes.
   * Starts background polling on first subscriber.
   * Returns an unsubscribe function.
   */
  onStateChange(cb: () => void): () => void {
    this._stateListeners.add(cb);
    this._subscriberCount++;
    this._startStatePoll();

    return () => {
      this._stateListeners.delete(cb);
      this._subscriberCount--;
      if (this._subscriberCount <= 0) {
        this._subscriberCount = 0;
        this._stopStatePoll();
      }
    };
  }

  // ─── Internal helpers ───────────────────────────────────────

  private _doStopScan(): void {
    this._stopScanPoll();
    this._scanCallback = null;
    // Tell bridge to stop scanning (fire-and-forget)
    void this._post<MutationOk>("/scan/stop", {}, MUTATION_TIMEOUT_MS).catch(() => {});
    if (this._adapterState === "scanning") {
      this._adapterState = "on";
      this._notifyStateChange();
    }
  }

  private _stopScanPoll(): void {
    if (this._scanPollTimer !== null) {
      clearInterval(this._scanPollTimer);
      this._scanPollTimer = null;
    }
  }

  private async _refreshState(): Promise<void> {
    try {
      const [stateRes] = await Promise.all([
        this._get<StateResponse>("/state", QUERY_TIMEOUT_MS),
      ]);
      const prev = this._adapterState;
      // Don't overwrite "scanning" with "on" while a local scan is active
      if (this._scanPollTimer === null) {
        this._adapterState = stateRes.adapterState ?? "on";
      }
      if (this._adapterState !== prev) this._notifyStateChange();
    } catch {
      // Bridge unreachable — keep last known state
    }
  }

  private async _refreshConnected(): Promise<void> {
    try {
      const res = await this._get<DevicesResponse>("/connected", QUERY_TIMEOUT_MS);
      this._connectedDevices = res.devices ?? [];
      this._notifyStateChange();
    } catch {
      // Keep last known connected state
    }
  }

  private _startStatePoll(): void {
    if (this._statePollTimer !== null) return;
    this._statePollTimer = setInterval(async () => {
      await this._refreshState();
      await this._refreshConnected();
    }, 3_000);
  }

  private _stopStatePoll(): void {
    if (this._statePollTimer !== null) {
      clearInterval(this._statePollTimer);
      this._statePollTimer = null;
    }
  }

  private _notifyStateChange(): void {
    for (const cb of this._stateListeners) {
      try { cb(); } catch { /* isolate */ }
    }
  }

  private async _get<T>(path: string, timeoutMs: number): Promise<T> {
    const res = await this._fetch(`${BRIDGE_BASE}${path}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`BT bridge responded ${res.status} for GET ${path}`);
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
      body:    JSON.stringify(body),
      signal:  AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({})) as { error?: string };
      throw new Error(j.error ?? `BT bridge responded ${res.status} for POST ${path}`);
    }
    return res.json() as Promise<T>;
  }
}
