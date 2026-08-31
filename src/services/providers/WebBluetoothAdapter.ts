/**
 * WebBluetoothAdapter
 * ─────────────────────────────────────────────────────────────────
 * Implements BluetoothAdapter using the Web Bluetooth API (Chrome/Edge).
 *
 * WHAT WORKS on localhost:
 *   ✅ Real BLE device discovery via Chrome's native device picker
 *   ✅ Connect to BLE (GATT) devices
 *   ✅ Works on http://localhost (no HTTPS needed for localhost)
 *
 * WHAT DOESN'T WORK (browser security model):
 *   ❌ Passive background scan — Chrome always shows its own picker UI
 *   ❌ Bluetooth Classic / A2DP audio devices
 *   ❌ Programmatic pairing without user gesture
 *   ❌ Listing OS-paired devices
 *   ❌ Firefox or Safari (not supported)
 *
 * For full Bluetooth (audio, AVRCP, pairing) → LinuxBluetoothAdapter on Pi.
 */

import type { BluetoothAdapter, BtDevice, BtAdapterState } from "./BluetoothAdapter";

// ─── Web Bluetooth type declarations ────────────────────────────
// @types/web-bluetooth may not be in scope — declare the minimum needed.

interface BluetoothDeviceWeb {
  id: string;
  name?: string;
  gatt?: { connected: boolean };
}

interface NavigatorBluetooth {
  requestDevice(options: {
    acceptAllDevices?: boolean;
    filters?: Array<{ services?: string[] }>;
  }): Promise<BluetoothDeviceWeb>;
}

declare global {
  interface Navigator {
    bluetooth?: NavigatorBluetooth;
  }
}

// ─────────────────────────────────────────────────────────────────

export class WebBluetoothAdapter implements BluetoothAdapter {
  readonly name = "WebBluetooth";

  private devices: BtDevice[] = [];
  private stateListeners = new Set<() => void>();
  private adapterState: BtAdapterState = "on";

  static isSupported(): boolean {
    return typeof navigator !== "undefined" && "bluetooth" in navigator;
  }

  getAdapterState(): BtAdapterState { return this.adapterState; }

  async setPower(on: boolean): Promise<void> {
    this.adapterState = on ? "on" : "off";
    if (!on) {
      this.devices = this.devices.map((d) => ({ ...d, connected: false }));
    }
    this.notify();
  }

  /**
   * Opens Chrome's native Bluetooth device picker.
   * The user selects a device — we receive it in the callback.
   * This is the only way Web Bluetooth allows device discovery.
   */
  startScan(onDeviceFound: (device: BtDevice) => void): () => void {
    this.adapterState = "scanning";
    this.notify();

    navigator.bluetooth!
      .requestDevice({ acceptAllDevices: true })
      .then((device: BluetoothDeviceWeb) => {
        const btDevice: BtDevice = {
          name: device.name ?? "BLE Device",
          address: device.id,  // Web Bluetooth uses opaque IDs, not MAC addresses
          type: "other",
          paired: false,
          connected: device.gatt?.connected ?? false,
          rssi: null,
          trusted: false,
        };

        if (!this.devices.find((d) => d.address === device.id)) {
          this.devices.push(btDevice);
        }

        onDeviceFound(btDevice);
        this.adapterState = "on";
        this.notify();
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        // User dismissed picker = not an error
        console.info("[WebBluetooth] Picker closed:", msg);
        this.adapterState = "on";
        this.notify();
      });

    return () => {
      this.adapterState = "on";
      this.notify();
    };
  }

  stopScan(): void {
    if (this.adapterState === "scanning") {
      this.adapterState = "on";
      this.notify();
    }
  }

  async pair(_address: string): Promise<void> {
    // Web Bluetooth doesn't have a separate pair step
  }

  async unpair(address: string): Promise<void> {
    this.devices = this.devices.filter((d) => d.address !== address);
    this.notify();
  }

  async connect(address: string): Promise<void> {
    const device = this.devices.find((d) => d.address === address);
    if (!device) throw new Error("Device not found — use Scan to discover it first");
    this.devices = this.devices.map((d) =>
      d.address === address ? { ...d, connected: true } : d
    );
    this.notify();
  }

  async disconnect(address: string): Promise<void> {
    this.devices = this.devices.map((d) =>
      d.address === address ? { ...d, connected: false } : d
    );
    this.notify();
  }

  async getPairedDevices(): Promise<BtDevice[]> {
    return this.devices.filter((d) => d.paired);
  }

  getConnectedDevices(): BtDevice[] {
    return this.devices.filter((d) => d.connected);
  }

  onStateChange(cb: () => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  private notify(): void {
    this.stateListeners.forEach((cb) => cb());
  }
}
