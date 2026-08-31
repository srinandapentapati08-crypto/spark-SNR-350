/**
 * Platform Wi-Fi Adapter Interface
 * ─────────────────────────────────────────────────────────────────
 * Abstracts the OS-level Wi-Fi stack.
 * WiFiService depends only on this interface.
 *
 * Concrete adapters:
 *   BrowserMockWiFiAdapter — simulated networks (dev/browser)
 *   LinuxWiFiAdapter       — future: NetworkManager via nmcli
 *
 * Production flow on Raspberry Pi:
 *   WiFiService → LinuxWiFiAdapter
 *     → nmcli dev wifi list
 *     → nmcli dev wifi connect <ssid> password <pwd>
 *     → nmcli con show --active
 */

export interface WiFiNetwork {
  ssid: string;
  bssid: string;
  /** Signal strength 0–100 */
  signal: number;
  /** Security protocol */
  security: "open" | "wpa2" | "wpa3" | "wep";
  frequency: number; // MHz
  saved: boolean;
  connected: boolean;
}

export type WiFiAdapterState = "off" | "on" | "scanning" | "connecting" | "unavailable";

export interface WiFiAdapter {
  readonly name: string;

  getAdapterState(): WiFiAdapterState;

  setPower(on: boolean): Promise<void>;

  /** Scan for available networks */
  scan(): Promise<WiFiNetwork[]>;

  /** Connect to a network. password required for secured networks. */
  connect(ssid: string, password?: string): Promise<void>;

  /** Disconnect from current network */
  disconnect(): Promise<void>;

  /** Get currently connected network, null if disconnected */
  getConnectedNetwork(): WiFiNetwork | null;

  /** Get saved/known networks */
  getSavedNetworks(): Promise<WiFiNetwork[]>;

  /** Forget a saved network */
  forgetNetwork(ssid: string): Promise<void>;

  /** Subscribe to state changes */
  onStateChange(cb: () => void): () => void;
}
