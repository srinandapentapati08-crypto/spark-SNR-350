/**
 * SPARK OS Store
 * ─────────────────────────────────────────────────────────────────
 * Global OS-level state. Deliberately scoped to what the OS shell
 * needs to function. Domain state (audio, bluetooth, weather, vehicle)
 * lives inside each service — not here.
 *
 * Architecture decision: AppId is defined here as a string union to
 * avoid importing AppRegistry (which would create a circular dep).
 * AppRegistry validates at register-time that ids match this union.
 *
 * See ADR-002 (Zustand) for rationale.
 */

import { create } from "zustand";
import { eventBus } from "./eventBus";
import { platform } from "../platform";
import type { SparkContext, SparkEdition, SparkUser } from "../types";

// ─── Boot ────────────────────────────────────────────────────────

/**
 * Staged boot phases reflect real initialization state.
 * "booting"  → services are registering
 * "welcome"  → services done, showing welcome/greeting
 * "ready"    → app shell is fully interactive
 */
export type BootPhase = "booting" | "welcome" | "ready";

// ─── App Navigation ─────────────────────────────────────────────

/**
 * All navigable app ids for SNR-350.
 * This union is the single source of truth for valid app IDs.
 * AppRegistry entries must use values from this type.
 *
 * "vehicle" — vehicle diagnostics / OBD telemetry view.
 *   showInDock: true so the rider can reach it from the dock.
 */
export type AppId = "home" | "music" | "maps" | "settings" | "vehicle";

// ─── OS State ────────────────────────────────────────────────────

interface OsState {
  // Identity
  edition: SparkEdition;
  user: SparkUser;
  context: SparkContext;

  // Boot
  bootPhase: BootPhase;

  // Navigation
  currentApp: AppId;
  history: AppId[];

  // Theme
  theme: "indoor" | "vehicle";

  // Display
  brightness: number; // 0–1

  // ─── Actions ──────────────────────────────────────────────────

  setBootPhase: (phase: BootPhase) => void;

  setContext: (context: SparkContext) => void;

  launchApp: (app: AppId) => void;

  goHome: () => void;

  goBack: () => void;

  setTheme: (theme: "indoor" | "vehicle") => void;

  setBrightness: (level: number) => void;

  updateUser: (patch: Partial<SparkUser>) => void;
}

// ─── Default User ────────────────────────────────────────────────

const DEFAULT_USER: SparkUser = {
  id: "nandu",
  name: "Nandu",
  displayName: "Nandu",
  units: "metric",
};

// ─── Store ───────────────────────────────────────────────────────

export const useOsStore = create<OsState>((set, get) => ({
  // Identity
  edition: "SNR-350",
  user: DEFAULT_USER,
  context: "parked",

  // Boot
  bootPhase: "booting",

  // Navigation
  currentApp: "home",
  history: [],

  // Theme — vehicle is the primary mode for SNR-350
  theme: "vehicle",

  brightness: 1,

  // ─── Boot ───────────────────────────────────────────────────

  setBootPhase: (phase) => {
    set({ bootPhase: phase });
    if (phase === "ready") {
      eventBus.emit("os:boot-phase-changed", { phase: "ready" });
    } else if (phase === "welcome") {
      eventBus.emit("os:boot-phase-changed", { phase: "welcome" });
    }
  },

  // ─── Context ────────────────────────────────────────────────

  setContext: (next) => {
    const prev = get().context;
    if (prev === next) return;
    set({ context: next });
    eventBus.emit("os:context-changed", { prev, next });
  },

  // ─── Navigation ─────────────────────────────────────────────

  launchApp: (app) => {
    const { currentApp, history } = get();
    if (app === currentApp) return;
    set({ currentApp: app, history: [...history, currentApp] });
    eventBus.emit("app:launched", { appId: app });
  },

  goHome: () => {
    const { currentApp } = get();
    if (currentApp === "home") return;
    eventBus.emit("app:closed", { appId: currentApp });
    set({ currentApp: "home", history: [] });
  },

  goBack: () => {
    const { history, currentApp } = get();
    if (history.length === 0) {
      get().goHome();
      return;
    }
    const prev = history[history.length - 1];
    eventBus.emit("app:closed", { appId: currentApp });
    set({ currentApp: prev, history: history.slice(0, -1) });
  },

  // ─── Theme ──────────────────────────────────────────────────

  setTheme: (theme) => {
    set({ theme });
    eventBus.emit("theme:changed", { theme });
  },

  // ─── Display ────────────────────────────────────────────────

  setBrightness: (level) => {
    const clamped = Math.min(1, Math.max(0, level));
    set({ brightness: clamped });
    // Drive the hardware adapter. On browser this is a no-op stub;
    // on Pi it writes to /sys/class/backlight/* via the display bridge.
    platform.display.setBrightness(clamped);
  },

  // ─── User ───────────────────────────────────────────────────

  updateUser: (patch) => {
    set((s) => ({ user: { ...s.user, ...patch } }));
  },
}));
