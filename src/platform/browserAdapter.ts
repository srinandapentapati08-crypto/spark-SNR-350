/**
 * Browser/dev implementation of the Platform (HAL) layer.
 * ─────────────────────────────────────────────────────────────────
 * Used for `npm run dev` on desktop and for browser-based testing.
 *
 * A future `piAdapter.ts` implements the same interfaces against real
 * GPIO / systemd / gpsd signals and is swapped in via platform/index.ts.
 * Nothing else in the codebase changes when that swap happens.
 */

import type {
  DisplayAdapter,
  GpsAdapter,
  GpsCoordinates,
  NetworkAdapter,
  NetworkState,
  PlatformCapabilities,
  PowerAdapter,
  StorageAdapter,
} from "./types";

// ─── Storage ────────────────────────────────────────────────────

const storageAdapter: StorageAdapter = {
  async get<T>(key: string): Promise<T | null> {
    const raw = window.localStorage.getItem(`spark:${key}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  async set<T>(key: string, value: T): Promise<void> {
    window.localStorage.setItem(`spark:${key}`, JSON.stringify(value));
  },
  async remove(key: string): Promise<void> {
    window.localStorage.removeItem(`spark:${key}`);
  },
  async clear(): Promise<void> {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k?.startsWith("spark:")) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  },
};

// ─── Power ──────────────────────────────────────────────────────

const powerAdapter: PowerAdapter = {
  onShutdownSignal(cb) {
    // On real hardware: subscribe to GPIO/systemd ignition-off signal.
    // In browser: simulate with beforeunload so shutdown path is exercised.
    const handler = () => cb();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  },
  getState() {
    return "on";
  },
};

// ─── Display ────────────────────────────────────────────────────

const displayAdapter: DisplayAdapter = {
  getBrightness: () => 1,
  setBrightness: (_level: number) => {
    // No-op in browser; real adapter writes to /sys/class/backlight/*
  },
  wake: () => {
    // No-op in browser; real adapter sends DPMS wake signal
  },
};

// ─── Network ────────────────────────────────────────────────────

const networkListeners = new Set<(state: NetworkState) => void>();

const networkAdapter: NetworkAdapter = {
  getState(): NetworkState {
    return navigator.onLine ? "connected" : "disconnected";
  },
  onStateChange(cb) {
    networkListeners.add(cb);
    const onOnline = () => cb("connected");
    const onOffline = () => cb("disconnected");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      networkListeners.delete(cb);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  },
  getSSID() {
    // Browser cannot read Wi-Fi SSID — real adapter reads from
    // /proc/net/wireless or via nmcli on the Pi.
    return navigator.onLine ? "SPARK-Hotspot (simulated)" : null;
  },
};

// ─── GPS ────────────────────────────────────────────────────────

let _lastGpsCoords: GpsCoordinates | null = null;
const gpsListeners = new Set<(coords: GpsCoordinates) => void>();

const gpsAdapter: GpsAdapter = {
  getCoordinates() {
    return _lastGpsCoords;
  },
  onLocationChange(cb) {
    gpsListeners.add(cb);
    // Use browser Geolocation API for dev simulation
    let watchId: number | null = null;
    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const coords: GpsCoordinates = {
            latitude:  pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy:  pos.coords.accuracy,
            heading:   pos.coords.heading,
            speed:     pos.coords.speed,
            altitude:  pos.coords.altitude,
            timestamp: Date.now(),
          };
          _lastGpsCoords = coords;
          cb(coords);
        },
        () => {
          // Permission denied or unavailable — not an error
        },
        { enableHighAccuracy: true, maximumAge: 2000 }
      );
    }
    return () => {
      gpsListeners.delete(cb);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  },
};

// ─── Platform Bundle ────────────────────────────────────────────

export const browserPlatform: PlatformCapabilities = {
  storage: storageAdapter,
  power: powerAdapter,
  display: displayAdapter,
  network: networkAdapter,
  gps: gpsAdapter,
  target: "browser-dev",
};
