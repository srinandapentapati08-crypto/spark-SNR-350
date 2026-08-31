/**
 * BrowserMockWiFiAdapter
 * ─────────────────────────────────────────────────────────────────
 * Full Wi-Fi simulation for browser/dev. Persists connected network
 * in localStorage so connection state survives page reload.
 *
 * On Raspberry Pi: replaced by LinuxWiFiAdapter (nmcli).
 */

import type { WiFiAdapter, WiFiNetwork, WiFiAdapterState } from "./WiFiAdapter";

const STORAGE_KEY = "spark:wifi:state";

interface PersistedWifiState {
  connectedSsid: string | null;
  savedSsids: string[];
}

const BASE_NETWORKS: WiFiNetwork[] = [
  { ssid: "SPARK-Hotspot",   bssid: "00:11:22:33:44:55", signal: 94, security: "wpa2", frequency: 2412, saved: true,  connected: false },
  { ssid: "AndroidAP_5G",    bssid: "AA:BB:CC:11:22:33", signal: 81, security: "wpa3", frequency: 5180, saved: false, connected: false },
  { ssid: "HOME_WIFI",       bssid: "DD:EE:FF:00:11:22", signal: 47, security: "wpa2", frequency: 2437, saved: true,  connected: false },
  { ssid: "CafeNet",         bssid: "11:22:33:44:55:66", signal: 29, security: "open", frequency: 2462, saved: false, connected: false },
  { ssid: "NeighborWifi_2G", bssid: "FF:EE:DD:CC:BB:AA", signal: 18, security: "wpa2", frequency: 2452, saved: false, connected: false },
];

function loadState(): PersistedWifiState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as PersistedWifiState;
  } catch { /* ignore */ }
  return { connectedSsid: null, savedSsids: ["SPARK-Hotspot", "HOME_WIFI"] };
}

function saveState(connectedSsid: string | null, networks: WiFiNetwork[]): void {
  try {
    const savedSsids = networks.filter((n) => n.saved).map((n) => n.ssid);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ connectedSsid, savedSsids }));
  } catch { /* ignore */ }
}

export class BrowserMockWiFiAdapter implements WiFiAdapter {
  readonly name = "BrowserMockWiFi";

  private adapterState: WiFiAdapterState = "on";
  private networks: WiFiNetwork[];
  private connectedNetwork: WiFiNetwork | null = null;
  private listeners = new Set<() => void>();

  constructor() {
    const persisted = loadState();
    // Restore saved status from storage
    this.networks = BASE_NETWORKS.map((n) => ({
      ...n,
      saved: persisted.savedSsids.includes(n.ssid),
    }));
    // Auto-restore connected state
    if (persisted.connectedSsid) {
      const net = this.networks.find((n) => n.ssid === persisted.connectedSsid);
      if (net) {
        this.networks = this.networks.map((n) =>
          n.ssid === persisted.connectedSsid ? { ...n, connected: true, saved: true } : n
        );
        this.connectedNetwork = { ...net, connected: true, saved: true };
      }
    }
  }

  getAdapterState(): WiFiAdapterState { return this.adapterState; }

  async setPower(on: boolean): Promise<void> {
    await this.delay(200);
    if (!on && this.connectedNetwork) {
      this.connectedNetwork = null;
      this.networks = this.networks.map((n) => ({ ...n, connected: false }));
      saveState(null, this.networks);
    }
    this.adapterState = on ? "on" : "off";
    this.notify();
  }

  async scan(): Promise<WiFiNetwork[]> {
    this.adapterState = "scanning";
    this.notify();
    await this.delay(1500);
    // Randomise signal strengths (simulate real scan variance)
    this.networks = this.networks.map((n) => ({
      ...n,
      signal: n.connected
        ? n.signal
        : Math.max(5, Math.min(100, n.signal + Math.floor((Math.random() - 0.5) * 12))),
    }));
    this.adapterState = "on";
    this.notify();
    return [...this.networks];
  }

  async connect(ssid: string, _password?: string): Promise<void> {
    const network = this.networks.find((n) => n.ssid === ssid);
    if (!network) throw new Error(`Network "${ssid}" not found`);

    this.adapterState = "connecting";
    this.notify();
    await this.delay(1800);

    this.networks = this.networks.map((n) => ({ ...n, connected: false }));
    const updated = { ...network, connected: true, saved: true };
    this.networks = this.networks.map((n) => (n.ssid === ssid ? updated : n));
    this.connectedNetwork = updated;
    this.adapterState = "on";
    saveState(ssid, this.networks);
    this.notify();
  }

  async disconnect(): Promise<void> {
    await this.delay(300);
    this.networks = this.networks.map((n) => ({ ...n, connected: false }));
    this.connectedNetwork = null;
    saveState(null, this.networks);
    this.notify();
  }

  getConnectedNetwork(): WiFiNetwork | null { return this.connectedNetwork; }

  async getSavedNetworks(): Promise<WiFiNetwork[]> {
    return this.networks.filter((n) => n.saved);
  }

  async forgetNetwork(ssid: string): Promise<void> {
    await this.delay(200);
    this.networks = this.networks.map((n) =>
      n.ssid === ssid ? { ...n, saved: false, connected: false } : n
    );
    if (this.connectedNetwork?.ssid === ssid) this.connectedNetwork = null;
    saveState(this.connectedNetwork?.ssid ?? null, this.networks);
    this.notify();
  }

  onStateChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void { this.listeners.forEach((cb) => cb()); }
  private delay(ms: number): Promise<void> { return new Promise((r) => setTimeout(r, ms)); }
}
