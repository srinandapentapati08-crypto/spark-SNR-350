/**
 * SPARK Platform (HAL) — Hardware Abstraction Layer
 * ─────────────────────────────────────────────────────────────────
 * Nothing above this layer (Services, Apps, Shells) is allowed to
 * import hardware-specific code directly. They only ever see these
 * interfaces. Swapping Raspberry Pi for another target means writing
 * a new adapter file, not touching a single Service or App.
 *
 * See ADR-003 for the rationale.
 */

// ─── Storage ────────────────────────────────────────────────────

export interface StorageAdapter {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
  /** Wipe all SPARK-namespaced keys — used for factory reset */
  clear(): Promise<void>;
}

// ─── Power ──────────────────────────────────────────────────────

export type PowerState = "on" | "shutting-down" | "suspended";

export interface PowerAdapter {
  /** Subscribe to ignition-off / power-down signal. Returns unsubscribe fn. */
  onShutdownSignal(cb: () => void): () => void;
  getState(): PowerState;
}

// ─── Display ────────────────────────────────────────────────────

export interface DisplayAdapter {
  getBrightness(): number;
  setBrightness(level: number): void;
  /** Wake screen from sleep */
  wake(): void;
}

// ─── Network ────────────────────────────────────────────────────

export type NetworkState = "connected" | "disconnected" | "connecting";

export interface NetworkAdapter {
  getState(): NetworkState;
  /** Subscribe to network state changes. Returns unsubscribe fn. */
  onStateChange(cb: (state: NetworkState) => void): () => void;
  /** SSID of connected network, null if disconnected */
  getSSID(): string | null;
}

// ─── GPS ────────────────────────────────────────────────────────

export interface GpsCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  heading: number | null;
  speed: number | null; // m/s
  altitude: number | null;
  /**
   * Unix timestamp (ms) of when this fix was recorded.
   * Sourced from gpsd TPV.time on Pi; Date.now() in browser.
   * Used by NavigationService to detect stale GPS signal.
   */
  timestamp: number;
}

export interface GpsAdapter {
  getCoordinates(): GpsCoordinates | null;
  onLocationChange(cb: (coords: GpsCoordinates) => void): () => void;
}

// ─── Capabilities Bundle ────────────────────────────────────────

export interface PlatformCapabilities {
  storage: StorageAdapter;
  power: PowerAdapter;
  display: DisplayAdapter;
  network: NetworkAdapter;
  gps: GpsAdapter;
  /** Identifies which concrete adapter set is active — diagnostics only */
  target: "browser-dev" | "raspberry-pi";
}
