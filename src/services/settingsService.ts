/**
 * SettingsService
 * ─────────────────────────────────────────────────────────────────
 * Persists and retrieves user preferences via the platform storage
 * adapter. Broadcasts changes via eventBus so unrelated listeners
 * (StatusBar, theme system) can react without coupling to Settings.
 *
 * Direct call convention: read/write settings by calling service
 * methods directly — do NOT route reads/writes through the eventBus.
 * See ADR-004.
 */

import { platform } from "../platform";
import { eventBus } from "../core/eventBus";

export interface SparkSettings {
  theme: "indoor" | "vehicle";
  units: "metric" | "imperial";
  brightness: number;         // 0–1
  bluetoothEnabled: boolean;
  wifiEnabled: boolean;
  /** SSID of the known hotspot to auto-connect */
  wifiSSID: string;
  /** Display name for the rider */
  riderName: string;
}

const DEFAULTS: SparkSettings = {
  theme: "vehicle",
  units: "metric",
  brightness: 1,
  bluetoothEnabled: true,
  wifiEnabled: true,
  wifiSSID: "",
  riderName: "Nandu",
};

class SettingsService {
  private cache: SparkSettings | null = null;

  async initialize(): Promise<void> {
    // Pre-warm the cache at boot so settings are sync-available afterwards
    await this.getAll();
  }

  async getAll(): Promise<SparkSettings> {
    if (this.cache) return this.cache;
    const stored = await platform.storage.get<Partial<SparkSettings>>("settings");
    this.cache = { ...DEFAULTS, ...stored };
    return this.cache;
  }

  async get<K extends keyof SparkSettings>(key: K): Promise<SparkSettings[K]> {
    const all = await this.getAll();
    return all[key];
  }

  /**
   * Returns the cached value synchronously.
   * Only safe to call after initialize() has completed.
   */
  getCached<K extends keyof SparkSettings>(key: K): SparkSettings[K] {
    const all = this.cache ?? DEFAULTS;
    return all[key];
  }

  async set<K extends keyof SparkSettings>(
    key: K,
    value: SparkSettings[K]
  ): Promise<void> {
    const all = await this.getAll();
    const next = { ...all, [key]: value };
    this.cache = next;
    await platform.storage.set("settings", next);
    eventBus.emit("settings:updated", { key, value });

    if (key === "theme") {
      eventBus.emit("theme:changed", { theme: value as "indoor" | "vehicle" });
    }
  }

  async reset(): Promise<void> {
    this.cache = { ...DEFAULTS };
    await platform.storage.set("settings", this.cache);
  }
}

export const settingsService = new SettingsService();
