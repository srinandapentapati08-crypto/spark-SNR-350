/**
 * Platform Bluetooth Adapter Interface
 * ─────────────────────────────────────────────────────────────────
 * Abstracts the OS-level Bluetooth stack.
 * BluetoothService depends only on this interface.
 *
 * Concrete adapters:
 *   BrowserMockAdapter   — simulated device list (dev/browser)
 *   LinuxBluetoothAdapter — future: BlueZ via bluetoothctl / D-Bus
 *
 * Production flow on Raspberry Pi:
 *   BluetoothService → LinuxBluetoothAdapter
 *     → shells out to: bluetoothctl scan on
 *                      bluetoothctl pair <addr>
 *                      bluetoothctl connect <addr>
 *   or via D-Bus org.bluez bindings
 */

export interface BtDevice {
  name: string;
  address: string;
  type: "audio" | "phone" | "hid" | "other";
  paired: boolean;
  connected: boolean;
  /** RSSI signal strength. null if not scanning. */
  rssi: number | null;
  trusted: boolean;
}

export type BtAdapterState = "off" | "on" | "scanning" | "unavailable";

export interface BluetoothAdapter {
  readonly name: string;

  /** Get current adapter power state */
  getAdapterState(): BtAdapterState;

  /** Power on/off the adapter */
  setPower(on: boolean): Promise<void>;

  /** Start device discovery. Returns unsubscribe fn. */
  startScan(onDeviceFound: (device: BtDevice) => void): () => void;

  /** Stop any active scan */
  stopScan(): void;

  /** Pair with a device */
  pair(address: string): Promise<void>;

  /** Remove pairing */
  unpair(address: string): Promise<void>;

  /** Connect a paired device */
  connect(address: string): Promise<void>;

  /** Disconnect a connected device */
  disconnect(address: string): Promise<void>;

  /** Get all known (paired) devices */
  getPairedDevices(): Promise<BtDevice[]>;

  /** Get currently connected devices */
  getConnectedDevices(): BtDevice[];

  /** Subscribe to adapter state / device changes */
  onStateChange(cb: () => void): () => void;
}
