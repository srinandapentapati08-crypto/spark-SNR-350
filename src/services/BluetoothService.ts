/**
 * BluetoothService
 * ─────────────────────────────────────────────────────────────────
 * Full Bluetooth state machine backed by a swappable platform adapter.
 *
 * Dependency chain:
 *   SettingsApp / StatusBar
 *         ↓
 *   BluetoothService (this file)
 *         ↓
 *   BluetoothAdapter (interface)
 *         ↓
 *   BrowserMockBluetoothAdapter  (dev/browser)
 *   LinuxBluetoothAdapter        (future: Pi production)
 *
 * Pattern: useSyncExternalStore-compatible (subscribe + getState).
 */

import { eventBus } from "../core/eventBus";
import type { BluetoothAdapter, BtDevice } from "./providers/BluetoothAdapter";
import { BrowserMockBluetoothAdapter } from "./providers/BrowserMockBluetoothAdapter";
import { WebBluetoothAdapter }         from "./providers/WebBluetoothAdapter";
import { LinuxBluetoothAdapter }       from "./providers/LinuxBluetoothAdapter";

export type { BtDevice };

export interface BluetoothState {
  enabled: boolean;
  scanning: boolean;
  availableDevices: BtDevice[];
  pairedDevices: BtDevice[];
  connectedDevices: BtDevice[];
  pendingAddress: string | null;
  error: string | null;
  /** true when using Web Bluetooth API (real BLE discovery, limited to BLE only) */
  isWebBluetooth: boolean;
}

type Listener = () => void;

class BluetoothService {
  private listeners = new Set<Listener>();
  private adapter: BluetoothAdapter;
  private stopScan: (() => void) | null = null;

  private state: BluetoothState = {
    enabled: true,
    scanning: false,
    availableDevices: [],
    pairedDevices: [],
    connectedDevices: [],
    pendingAddress: null,
    error: null,
    isWebBluetooth: WebBluetoothAdapter.isSupported(),
  };

  constructor() {
    // VITE_TARGET=pi  → LinuxBluetoothAdapter (BlueZ via pi/bluetooth-server.js)
    // VITE_TARGET=*   → WebBluetoothAdapter if Web BT API available, else BrowserMock
    //
    // import.meta.env.VITE_TARGET is resolved at Vite build time.
    // The unused branch is tree-shaken, so the browser build never
    // contains LinuxBluetoothAdapter code.
    if ((import.meta.env.VITE_TARGET as string) === "pi") {
      this.adapter = new LinuxBluetoothAdapter();
      this.state   = { ...this.state, isWebBluetooth: false };
    } else {
      this.adapter = WebBluetoothAdapter.isSupported()
        ? new WebBluetoothAdapter()
        : new BrowserMockBluetoothAdapter();
    }
  }

  getState(): BluetoothState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  private setState(patch: Partial<BluetoothState>): void {
    this.state = { ...this.state, ...patch };
    this.notify();
  }

  async initialize(): Promise<void> {
    // Load paired devices from adapter
    const paired = await this.adapter.getPairedDevices();
    const connected = this.adapter.getConnectedDevices();
    this.setState({
      enabled: this.adapter.getAdapterState() !== "off",
      pairedDevices: paired,
      connectedDevices: connected,
    });

    // Subscribe to adapter state changes
    this.adapter.onStateChange(() => {
      const connected = this.adapter.getConnectedDevices();
      this.setState({
        enabled: this.adapter.getAdapterState() !== "off",
        scanning: this.adapter.getAdapterState() === "scanning",
        connectedDevices: connected,
      });
    });
  }

  async setEnabled(enabled: boolean): Promise<void> {
    try {
      await this.adapter.setPower(enabled);
      if (!enabled) this.stopScan?.();
      this.setState({ enabled, error: null });
      eventBus.emit("bluetooth:state-changed", { enabled });
    } catch (err) {
      this.setState({ error: err instanceof Error ? err.message : "Failed to toggle Bluetooth" });
    }
  }

  startScan(): void {
    if (this.state.scanning) return;
    this.setState({ scanning: true, availableDevices: [] });

    const stop = this.adapter.startScan((device) => {
      const existing = this.state.availableDevices.find((d) => d.address === device.address);
      const updated = existing
        ? this.state.availableDevices.map((d) => d.address === device.address ? device : d)
        : [...this.state.availableDevices, device];
      this.setState({ availableDevices: updated });
    });

    this.stopScan = () => {
      stop();
      this.setState({ scanning: false });
      this.stopScan = null;
    };

    // Auto-stop after 15 seconds
    setTimeout(() => this.stopScan?.(), 15000);
  }

  stopScanning(): void {
    this.stopScan?.();
  }

  async connect(address: string): Promise<void> {
    this.setState({ pendingAddress: address, error: null });
    try {
      // Pair first if not already paired
      const isPaired = this.state.pairedDevices.some((d) => d.address === address);
      if (!isPaired) await this.adapter.pair(address);

      await this.adapter.connect(address);

      const paired = await this.adapter.getPairedDevices();
      const connected = this.adapter.getConnectedDevices();
      this.setState({ pairedDevices: paired, connectedDevices: connected, pendingAddress: null });

      const device = connected.find((d) => d.address === address);
      if (device) {
        eventBus.emit("bluetooth:device-connected", { name: device.name, address });
      }
    } catch (err) {
      this.setState({
        pendingAddress: null,
        error: err instanceof Error ? err.message : "Connection failed",
      });
    }
  }

  async disconnect(address: string): Promise<void> {
    this.setState({ pendingAddress: address, error: null });
    try {
      const device = this.state.connectedDevices.find((d) => d.address === address);
      await this.adapter.disconnect(address);
      const connected = this.adapter.getConnectedDevices();
      this.setState({ connectedDevices: connected, pendingAddress: null });
      if (device) eventBus.emit("bluetooth:device-disconnected", { name: device.name });
    } catch (err) {
      this.setState({
        pendingAddress: null,
        error: err instanceof Error ? err.message : "Disconnect failed",
      });
    }
  }

  async forget(address: string): Promise<void> {
    await this.disconnect(address).catch(() => {/* already disconnected */});
    await this.adapter.unpair(address);
    const paired = await this.adapter.getPairedDevices();
    this.setState({ pairedDevices: paired });
  }

  isAudioDeviceConnected(): boolean {
    return this.state.connectedDevices.some((d) => d.type === "audio");
  }
}

export const bluetoothService = new BluetoothService();
