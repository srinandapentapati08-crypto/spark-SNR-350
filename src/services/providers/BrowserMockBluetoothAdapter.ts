/**
 * BrowserMockBluetoothAdapter
 * ─────────────────────────────────────────────────────────────────
 * Full Bluetooth simulation for browser/dev. Persists paired and
 * connected devices in localStorage so state survives page reload.
 *
 * On Raspberry Pi: replaced by LinuxBluetoothAdapter (BlueZ/D-Bus).
 */

import type { BluetoothAdapter, BtDevice, BtAdapterState } from "./BluetoothAdapter";

const STORAGE_KEY = "spark:bt:devices";

const INITIAL_PAIRED: BtDevice[] = [
  { name: "JBL Clip 4",   address: "AA:BB:CC:DD:EE:01", type: "audio", paired: true,  connected: false, rssi: null, trusted: true  },
  { name: "SPARK Phone",  address: "AA:BB:CC:DD:EE:02", type: "phone", paired: true,  connected: false, rssi: null, trusted: true  },
];

const SCAN_POOL: BtDevice[] = [
  { name: "JBL Clip 4",     address: "AA:BB:CC:DD:EE:01", type: "audio", paired: true,  connected: false, rssi: -48, trusted: true  },
  { name: "SPARK Phone",    address: "AA:BB:CC:DD:EE:02", type: "phone", paired: true,  connected: false, rssi: -55, trusted: true  },
  { name: "Bose QC35 II",   address: "AA:BB:CC:DD:EE:03", type: "audio", paired: false, connected: false, rssi: -72, trusted: false },
  { name: "Sony WH-1000XM5",address: "AA:BB:CC:DD:EE:05", type: "audio", paired: false, connected: false, rssi: -65, trusted: false },
  { name: "Unknown Device", address: "AA:BB:CC:DD:EE:04", type: "other", paired: false, connected: false, rssi: -88, trusted: false },
];

function loadDevices(): BtDevice[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as BtDevice[];
  } catch { /* ignore */ }
  return INITIAL_PAIRED.map((d) => ({ ...d }));
}

function saveDevices(devices: BtDevice[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(devices));
  } catch { /* ignore */ }
}

export class BrowserMockBluetoothAdapter implements BluetoothAdapter {
  readonly name = "BrowserMock";

  private adapterState: BtAdapterState = "on";
  private devices: BtDevice[] = loadDevices();
  private stateListeners = new Set<() => void>();
  private scanTimer: ReturnType<typeof setInterval> | null = null;

  getAdapterState(): BtAdapterState {
    return this.adapterState;
  }

  async setPower(on: boolean): Promise<void> {
    await this.delay(300);
    this.adapterState = on ? "on" : "off";
    if (!on) {
      this.devices = this.devices.map((d) => ({ ...d, connected: false, rssi: null }));
      saveDevices(this.devices);
    }
    this.notify();
  }

  startScan(onDeviceFound: (device: BtDevice) => void): () => void {
    this.adapterState = "scanning";
    this.notify();

    let i = 0;
    const shuffled = [...SCAN_POOL].sort(() => Math.random() - 0.5);
    const timer = setInterval(() => {
      if (i < shuffled.length) {
        // Merge scan result with current paired/connected state
        const existing = this.devices.find((d) => d.address === shuffled[i].address);
        const device: BtDevice = {
          ...shuffled[i],
          ...(existing ? { paired: existing.paired, connected: existing.connected, trusted: existing.trusted } : {}),
          rssi: -40 - Math.floor(Math.random() * 50),
        };
        onDeviceFound(device);
        i++;
      } else {
        clearInterval(timer);
        this.adapterState = "on";
        this.notify();
      }
    }, 700);

    this.scanTimer = timer;
    return () => {
      clearInterval(timer);
      if (this.adapterState === "scanning") {
        this.adapterState = "on";
        this.notify();
      }
    };
  }

  stopScan(): void {
    if (this.scanTimer) { clearInterval(this.scanTimer); this.scanTimer = null; }
    if (this.adapterState === "scanning") { this.adapterState = "on"; this.notify(); }
  }

  async pair(address: string): Promise<void> {
    await this.delay(1200);
    const pool = SCAN_POOL.find((d) => d.address === address);
    const existing = this.devices.find((d) => d.address === address);
    if (existing) {
      this.devices = this.devices.map((d) => d.address === address ? { ...d, paired: true } : d);
    } else if (pool) {
      this.devices.push({ ...pool, paired: true });
    }
    saveDevices(this.devices);
    this.notify();
  }

  async unpair(address: string): Promise<void> {
    await this.delay(400);
    this.devices = this.devices.filter((d) => d.address !== address);
    saveDevices(this.devices);
    this.notify();
  }

  async connect(address: string): Promise<void> {
    await this.delay(600);
    this.devices = this.devices.map((d) =>
      d.address === address ? { ...d, connected: true, rssi: -52 } : d
    );
    saveDevices(this.devices);
    this.notify();
  }

  async disconnect(address: string): Promise<void> {
    await this.delay(300);
    this.devices = this.devices.map((d) =>
      d.address === address ? { ...d, connected: false, rssi: null } : d
    );
    saveDevices(this.devices);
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

  private notify(): void { this.stateListeners.forEach((cb) => cb()); }
  private delay(ms: number): Promise<void> { return new Promise((r) => setTimeout(r, ms)); }
}
