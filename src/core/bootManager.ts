/**
 * SPARK Boot Manager — SNR-350
 * ─────────────────────────────────────────────────────────────────
 * Boot must complete in under 500ms for the OS to feel responsive.
 *
 * Rules:
 *  - Only Settings is truly blocking (theme must be set before render).
 *  - Everything else is fire-and-forget or parallelised.
 *  - Network-dependent services (Weather, Music) NEVER block boot.
 *  - Mock scan delays NEVER run during boot.
 */

import { serviceRegistry } from "./serviceRegistry";
import { useOsStore } from "./osStore";
import { eventBus } from "./eventBus";
import { platform } from "../platform";

import { authService }         from "../services/AuthService";
import { settingsService }     from "../services/settingsService";
import { vehicleService }      from "../services/VehicleService";
import { bluetoothService }    from "../services/BluetoothService";
import { wifiService }         from "../services/WiFiService";
import { musicService }        from "../services/MusicService";
import { weatherService }      from "../services/WeatherService";
import { navigationService }   from "../services/NavigationService";
import { notificationService } from "../services/notificationService";

// Only these two are truly "must be done before the shell is interactive"
// (per this file's own header rule). Everything else — including the
// Phase 4 network services — must never gate the ready transition.
const BLOCKING_SERVICE_IDS = ["auth", "settings"];

// Floor for the boot-to-ready transition.
//
// Timing breakdown:
//   0.0 s  — boot starts
//   3.2 s  — entrance done, row 1 (S · System) fades in
//   4.6 s  — row 2 (P · Personalized)
//   6.0 s  — row 3 (A · Assistance)
//   7.4 s  — row 4 (R · Reasoning)
//   8.8 s  — row 5 (K · Knowledge)
//  10.2 s  — all rows visible
//  11.0 s  — SYSTEM READY banner appears
//  12.6 s  — banner fades, ring collapses
//  ~14 s   — dashboard
//
const MIN_READY_DELAY_MS = 13500;

export async function bootSpark(): Promise<void> {
  const bootStartedAt = Date.now();
  const { setBootPhase } = useOsStore.getState();

  // ── Phase 1: BLOCKING — must complete before shell renders ────
  // Auth first — restores session and syncs user into OS store.
  await serviceRegistry.register("auth", "Auth", async () => {
    await authService.initialize();
  });

  // Settings second — theme must be applied before any UI paints.
  await serviceRegistry.register("settings", "Settings", async () => {
    await settingsService.initialize();
    const theme = await settingsService.get("theme");
    useOsStore.getState().setTheme(theme);
  });

  // ── Phase 2: Synchronous init — no network, no delays ─────────
  // These complete instantly and don't need to be awaited individually.
  await serviceRegistry.register("vehicle", "Vehicle", async () => {
    await vehicleService.initialize(); // no-op, starts disconnected
  });

  await serviceRegistry.register("bluetooth", "Bluetooth", async () => {
    await bluetoothService.initialize(); // loads paired devices from adapter sync
  });

  await serviceRegistry.register("wifi", "Wi-Fi", async () => {
    await wifiService.initializeWithoutScan(); // loads saved networks only, NO scan
  });

  await serviceRegistry.register("notifications", "Notifications", async () => {
    notificationService.getState();
  });

  // ── Phase 3: Move to welcome screen NOW ───────────────────────
  setBootPhase("welcome");

  // ── Phase 4: Network services init in background ──────────────
  // These run after the welcome screen appears and never block navigation.
  serviceRegistry.register("weather", "Weather", async () => {
    await weatherService.initialize();
  }).catch(() => {/* already handled inside service */});

  serviceRegistry.register("navigation", "Navigation", async () => {
    await navigationService.initialize();
  }).catch(() => {/* already handled inside service */});

  serviceRegistry.register("music", "Music", async () => {
    musicService.initialize().catch(() => {/* sets status to "offline" */});
  }).catch(() => {/* already handled */});

  // ── Phase 5: Transition to ready ──────────────────────────────
  // "ready" means the shell is genuinely interactive, not just "some
  // time has passed" — so we gate on the blocking services actually
  // finishing (areComplete() also already treats "failed" as complete,
  // per ADR-006, so one broken service still can't block this).
  // MIN_READY_DELAY_MS is a floor only, so the boot animation never
  // feels rushed on a fast warm boot. See ADR-013.
  const waitForBlockingServices = (): Promise<void> =>
    new Promise((resolve) => {
      const check = () => {
        if (serviceRegistry.areComplete(BLOCKING_SERVICE_IDS)) {
          resolve();
          return;
        }
        setTimeout(check, 50);
      };
      check();
    });

  await waitForBlockingServices();

  const elapsedMs = Date.now() - bootStartedAt;
  const remainingMs = Math.max(0, MIN_READY_DELAY_MS - elapsedMs);
  setTimeout(() => {
    useOsStore.getState().setBootPhase("ready");
  }, remainingMs);

  // ── Phase 6: Platform power monitoring ────────────────────────
  // Subscribe to the ignition-off signal from the platform layer.
  // On Pi: piAdapter polls /run/spark-power-state via localhost:4174
  //        and fires this callback when state transitions to
  //        "shutting-down" (i.e. ignition has been off for 3 s).
  // On browser: browserAdapter fires on window.beforeunload (tab close).
  //
  // The callback emits "power:state-changed" onto the event bus so any
  // future UI component (e.g. a "Shutting down…" overlay) can react
  // without needing a reference to the platform object. The subscription
  // is intentionally never cancelled — it must live for the entire OS
  // session, and bootSpark() is called exactly once.
  platform.power.onShutdownSignal(() => {
    eventBus.emit("power:state-changed", { state: "shutting-down" });
  });
}
