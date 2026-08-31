/**
 * SPARK App Registry
 * ─────────────────────────────────────────────────────────────────
 * Maps AppId strings to their React component, display metadata,
 * and optional app-level configuration.
 *
 * Design decisions:
 * - Registry lives here, not in osStore, to avoid the store importing
 *   React components (circular dependency risk, harder tree-shaking).
 * - The component type is lazy-loadable by design — future builds can
 *   change `component: React.ComponentType` to
 *   `component: React.LazyExoticComponent<...>` without touching apps.
 * - `showInDock` allows future apps (vehicle diagnostics, debug panel)
 *   to exist in the registry without appearing in the nav dock.
 */

import type { ComponentType } from "react";
import { HomeApp } from "../apps/home/HomeApp";
import { MusicApp } from "../apps/music/MusicApp";
import { MapsApp } from "../apps/maps/MapsApp";
import { SettingsApp } from "../apps/settings/SettingsApp";
import { VehicleApp } from "../apps/vehicle/VehicleApp";
import type { AppId } from "./osStore";

export interface SparkApp {
  id: AppId;
  title: string;
  component: ComponentType;
  /** Whether the app appears in the bottom navigation dock */
  showInDock: boolean;
  /** Whether the app's content should scroll or fill the viewport */
  scrollable: boolean;
}

export const appRegistry: Record<AppId, SparkApp> = {
  home: {
    id: "home",
    title: "Home",
    component: HomeApp,
    showInDock: true,
    scrollable: true,
  },
  music: {
    id: "music",
    title: "Music",
    component: MusicApp,
    showInDock: true,
    scrollable: false,
  },
  maps: {
    id: "maps",
    title: "Maps",
    component: MapsApp,
    showInDock: true,
    scrollable: false,
  },
  settings: {
    id: "settings",
    title: "Settings",
    component: SettingsApp,
    showInDock: true,
    scrollable: true,
  },
  vehicle: {
    id: "vehicle",
    title: "Vehicle",
    component: VehicleApp,
    // Shown in dock so the rider can always reach telemetry.
    // showInDock: false keeps it accessible via launchApp("vehicle")
    // without crowding the dock — set true because SNR-350 is the
    // primary use case and the vehicle screen is first-class.
    showInDock: true,
    scrollable: true,
  },
};

/** Convenience: get only the apps that appear in the dock, in order */
export const dockApps = Object.values(appRegistry).filter((a) => a.showInDock);
