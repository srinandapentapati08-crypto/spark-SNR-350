/**
 * WiFiService
 * ─────────────────────────────────────────────────────────────────
 * Full Wi-Fi state machine backed by a swappable platform adapter.
 *
 * Dependency chain:
 *   SettingsApp
 *         ↓
 *   WiFiService (this file)
 *         ↓
 *   WiFiAdapter (interface)
 *         ↓
 *   BrowserMockWiFiAdapter  (dev/browser)
 *   LinuxWiFiAdapter        (future: Pi production via nmcli)
 *
 * Pattern: useSyncExternalStore-compatible (subscribe + getState).
 */

import type { WiFiAdapter, WiFiNetwork, WiFiAdapterState } from "./providers/WiFiAdapter";
import { BrowserMockWiFiAdapter } from "./providers/BrowserMockWiFiAdapter";
import { LinuxWiFiAdapter }       from "./providers/LinuxWiFiAdapter";

export type { WiFiNetwork };

export interface WiFiState {
  enabled: boolean;
  adapterState: WiFiAdapterState;
  connectedNetwork: WiFiNetwork | null;
  availableNetworks: WiFiNetwork[];
  savedNetworks: WiFiNetwork[];
  /** SSID being connected to — for loading state */
  pendingSSID: string | null;
  error: string | null;
}

type Listener = () => void;

class WiFiService {
  private listeners = new Set<Listener>();
  private adapter: WiFiAdapter;

  private state: WiFiState = {
    enabled: true,
    adapterState: "on",
    connectedNetwork: null,
    availableNetworks: [],
    savedNetworks: [],
    pendingSSID: null,
    error: null,
  };

  constructor() {
    // VITE_TARGET=pi  → LinuxWiFiAdapter (nmcli via pi/wifi-server.js)
    // VITE_TARGET=*   → BrowserMockWiFiAdapter (simulated, dev/browser)
    //
    // import.meta.env.VITE_TARGET is evaluated at Vite build time.
    // The unused branch is tree-shaken from the production bundle,
    // so the browser build never contains LinuxWiFiAdapter code.
    this.adapter = (import.meta.env.VITE_TARGET as string) === "pi"
      ? new LinuxWiFiAdapter()
      : new BrowserMockWiFiAdapter();
  }

  getState(): WiFiState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  private setState(patch: Partial<WiFiState>): void {
    this.state = { ...this.state, ...patch };
    this.notify();
  }

  async initialize(): Promise<void> {
    await this.initializeWithoutScan();
    // Trigger scan after init — non-blocking, must not block boot
    if (this.state.enabled) {
      this.scan().catch(() => {/* non-critical */});
    }
  }

  /**
   * Boot-safe init: loads saved networks only, NO scan delay.
   * Called by bootManager to avoid the mock scan's 1.5s delay.
   */
  async initializeWithoutScan(): Promise<void> {
    const saved = await this.adapter.getSavedNetworks();
    const connected = this.adapter.getConnectedNetwork();

    this.setState({
      enabled: this.adapter.getAdapterState() !== "off",
      adapterState: this.adapter.getAdapterState(),
      connectedNetwork: connected,
      savedNetworks: saved,
    });

    this.adapter.onStateChange(() => {
      this.setState({
        enabled: this.adapter.getAdapterState() !== "off",
        adapterState: this.adapter.getAdapterState(),
        connectedNetwork: this.adapter.getConnectedNetwork(),
      });
    });
  }

  async setEnabled(enabled: boolean): Promise<void> {
    try {
      await this.adapter.setPower(enabled);
      this.setState({
        enabled,
        adapterState: this.adapter.getAdapterState(),
        connectedNetwork: enabled ? this.adapter.getConnectedNetwork() : null,
        error: null,
      });
    } catch (err) {
      this.setState({ error: err instanceof Error ? err.message : "Failed to toggle Wi-Fi" });
    }
  }

  async scan(): Promise<void> {
    if (!this.state.enabled) return;
    this.setState({ adapterState: "scanning" });
    try {
      const networks = await this.adapter.scan();
      this.setState({ availableNetworks: networks, adapterState: "on" });
    } catch {
      this.setState({ adapterState: "on" });
    }
  }

  async connect(ssid: string, password?: string): Promise<void> {
    this.setState({ pendingSSID: ssid, error: null });
    try {
      await this.adapter.connect(ssid, password);
      const connected = this.adapter.getConnectedNetwork();
      const saved = await this.adapter.getSavedNetworks();
      this.setState({ connectedNetwork: connected, savedNetworks: saved, pendingSSID: null });
    } catch (err) {
      this.setState({
        pendingSSID: null,
        error: err instanceof Error ? err.message : "Connection failed",
      });
    }
  }

  async disconnect(): Promise<void> {
    await this.adapter.disconnect();
    this.setState({ connectedNetwork: null });
  }

  async forget(ssid: string): Promise<void> {
    await this.adapter.forgetNetwork(ssid);
    const saved = await this.adapter.getSavedNetworks();
    this.setState({ savedNetworks: saved });
  }
}

export const wifiService = new WiFiService();
