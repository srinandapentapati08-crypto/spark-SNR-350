# SPARK OS — Phase 1.1: SNR-350 Stabilization & Pi-Portability Audit

**Date:** 2026-08-09  
**Branch scope:** v0.3.3  
**Edition target:** SNR-350

---

## 1. What Was Audited

| Area | Files Inspected |
|------|----------------|
| Core | `src/core/AppManager.tsx`, `AppRegistry.ts`, `bootManager.ts`, `BootScreen.tsx`, `eventBus.ts`, `LifecycleBoundary.tsx`, `osStore.ts`, `serviceRegistry.ts` |
| Services | `VehicleService.ts`, `AuthService.ts`, `BluetoothService.ts`, `WiFiService.ts`, `WeatherService.ts`, `MusicService.ts`, `NavigationService.ts`, `notificationService.ts`, `settingsService.ts`, `VoiceService.ts` |
| Providers | All files in `src/services/providers/` (14 files) |
| Platform | `src/platform/types.ts`, `browserAdapter.ts`, `index.ts` |
| Apps | `src/apps/vehicle/*`, `src/apps/home/*`, `src/apps/music/*`, `src/apps/maps/*`, `src/apps/settings/*` |
| Hooks | All files in `src/hooks/` |
| Types | `src/types/spark.ts`, `index.ts` |
| Shells | `src/shells/vehicle/VehicleShell.tsx` |
| Pi | `pi/setup.sh`, `pi/systemd/*`, `pi/scripts/ignition_watch.py`, `pi/plymouth/*` |
| ADRs | ADR-001 through ADR-013 |

---

## 2. What Was Changed

### Task 1 — VehicleApp Registration

**`src/core/osStore.ts`**  
Added `"vehicle"` to the `AppId` union type. This is the single source of truth for valid app IDs. The comment was updated to document the vehicle app's purpose.

**`src/core/AppRegistry.ts`**  
- Imported `VehicleApp` component.
- Added `vehicle` entry to `appRegistry` with `showInDock: true` and `scrollable: true`.

**`src/components/navigation/SparkDock.tsx`**  
Added `{ id: "vehicle", label: "Vehicle", Icon: SparkIcon.Motorcycle }` to the `ITEMS` array, positioned between Maps and Settings. Uses the existing `SparkIcon.Motorcycle` icon — no new icons added.

---

### Task 2 — Vehicle Demo Provider Cleanup

**`src/services/providers/MockVehicleProvider.ts`** _(new file)_  
Extracted all simulation logic from `VehicleService` into a dedicated provider class. Key guarantees:
- Class header explicitly states DEVELOPER/SIMULATION USE ONLY.
- `DEMO_VEHICLE` constant names the simulated vehicle so it's never confused with a real VIN.
- `start()` / `stop()` lifecycle methods.
- Communicates back via `TelemetryCallback` and `BatchCallback` interfaces — the provider never touches `VehicleService` state directly.
- Phase timers are tracked in `this.phaseTimers[]` so `stop()` cleanly cancels them even if called before Phase 2.

**`src/services/VehicleService.ts`**  
- Added `isDemo: boolean` field to `VehicleState` (default `false`).
- `DISCONNECTED_STATE` initialises `isDemo: false`.
- `connectBridge()` explicitly sets `isDemo: false` — the real production path can never set the demo flag.
- `connectDemo()` sets `isDemo: true`, delegates simulation to `MockVehicleProvider`, and guards callbacks so no demo updates land after `disconnect()`.
- Removed `startLiveSimulation()`, `stopLiveSimulation()`, all `setTimeout` calls and the `setInterval` — those now live exclusively in `MockVehicleProvider`.
- `disconnect()` calls `stopDemo()` to cancel provider timers before resetting state.

**`src/apps/vehicle/VehicleApp.tsx`**  
- Added amber SIMULATION banner rendered only when `state.isDemo === true`.
- "Disconnect Demo" button is now rendered only in demo mode (was always visible before).
- Reformatted dense MetricCard one-liners into multi-line JSX for readability.

**`src/apps/home/RideStatusCard.tsx`**  
Added a small `DEMO` label in amber below the model name when `state.isDemo === true`, so the home screen also communicates simulation state.

---

### Task 3 — Browser API Audit

**`src/services/NavigationService.ts`**  
`initGps()` previously called `navigator.geolocation.watchPosition()` directly, bypassing the platform layer (violating ADR-003). Fixed to route through `platform.gps.onLocationChange()` and `platform.gps.getCoordinates()`. On Pi this will transparently call the future `gpsd`-backed adapter instead of browser Geolocation.

**All other browser API usage was confirmed legitimate:**

| API | Location | Verdict |
|-----|----------|---------|
| `window.localStorage` | `platform/browserAdapter.ts` | ✓ Correct — platform layer only |
| `navigator.onLine` | `platform/browserAdapter.ts` | ✓ Correct — platform layer only |
| `window.addEventListener` (online/offline/beforeunload) | `platform/browserAdapter.ts` | ✓ Correct — platform layer only |
| `navigator.geolocation.watchPosition` | `platform/browserAdapter.ts` GPS adapter | ✓ Correct — platform layer only |
| `navigator.bluetooth.requestDevice` | `WebBluetoothAdapter.ts` | ✓ Correct — provider implementation |
| `localStorage` (direct) | `BrowserMockBluetoothAdapter.ts`, `BrowserMockWiFiAdapter.ts` | ✓ Acceptable — mock providers for dev only |
| `document.createElement`, `window.google`, `atob` | `GoogleAuthProvider.ts` | ✓ Correct — external auth provider |
| `document.createElement`, `window.YT` | `YouTubeMusicProvider.ts` | ✓ Correct — external media provider |
| `document.createElement`, `document.querySelector` | `MapLibreProvider.ts` | ✓ Correct — external maps provider |
| `fetch()` | `OpenMeteoProvider.ts`, `MapLibreProvider.ts`, `YouTubeMusicProvider.ts` | ✓ Correct — provider implementations |

---

### Task 4 — Offline/Error/Unknown State Audit

All services were verified against the ADR-012 offline-first requirement:

| Service | Network failure behaviour | Blank screen? | Infinite load? | Invents data? |
|---------|--------------------------|---------------|----------------|---------------|
| `WeatherService` | Preserves cached data + `offline: true`; no-cache fallback sets `conditionLabel: "Unavailable"` | No | No | No |
| `NavigationService` | `mapProviderOffline: true`; recent destinations available from `platform.storage`; route failure surfaces `routeError` string | No | No | No |
| `MusicService` | `status: "offline"` on init failure; controls disabled; last track metadata preserved | No | No | No |
| `BluetoothService` | All adapter calls try/catch; errors in `state.error`; `ServiceRegistry` catches init failure | No | No | No |
| `WiFiService` | All adapter calls try/catch; errors in `state.error`; `ServiceRegistry` catches init failure | No | No | No |
| `AuthService` | Falls back to `"unauthenticated"`; `MockAuthProvider` used when no Google Client ID | No | No | No |
| `VehicleService` | Starts fully disconnected; `initialize()` is a no-op; all 20 fields null until real bridge | No | No | No |

`MetricCard` renders `"N/A"` for any null value — confirmed.  
`LifecycleBoundary` (ADR-006) wraps every app — any unhandled render error shows a fallback rather than a blank screen.

No changes required for Task 4 beyond the Task 2 VehicleService work.

---

## 3. What Remains Browser-Only

The following capabilities have no Pi counterpart yet and use browser APIs through the platform or provider layer:

| Capability | Current implementation | Why browser-only |
|------------|----------------------|-----------------|
| Storage | `localStorage` via `browserAdapter.ts` | Pi needs filesystem or SQLite; adapter swap point is `platform/index.ts` |
| Network state | `navigator.onLine` + window events | Pi needs `NetworkManager` DBus via nmcli |
| GPS | Browser `navigator.geolocation` via `browserAdapter.ts` GPS adapter | Pi needs `gpsd` socket |
| Bluetooth | `navigator.bluetooth` (BLE only, Chrome) + `BrowserMockBluetoothAdapter` | Pi needs BlueZ DBus (supports A2DP, BR/EDR, BLE) |
| Wi-Fi | `BrowserMockWiFiAdapter` (simulated) | Pi needs `wpa_supplicant` + `nmcli` |
| Display brightness | No-op stubs in `browserAdapter.ts` | Pi needs `/sys/class/backlight/*` |
| Power/ignition signal | `window.beforeunload` shim | Pi uses GPIO17 + `ignition_watch.py` (already implemented in `pi/scripts/`) |
| Audio output | YouTube IFrame API (browser only) | Pi needs ALSA/PipeWire + AVRCP |

---

## 4. What Requires Raspberry Pi Hardware

Before any of these can be implemented, the corresponding Pi adapter must be written in `src/platform/piAdapter.ts` or a new provider file, and `src/platform/index.ts` must be updated to select it when `VITE_TARGET=pi`.

| Feature | Required Pi component | ADR |
|---------|----------------------|-----|
| Persistent storage | `piAdapter.ts` → `StorageAdapter` using filesystem (JSON or SQLite) | ADR-003 |
| GPS coordinates | `piAdapter.ts` → `GpsAdapter` using `gpsd` socket | ADR-003 |
| Display brightness | `piAdapter.ts` → `DisplayAdapter` writing `/sys/class/backlight/*/brightness` | ADR-003 |
| Ignition/power state | `piAdapter.ts` → `PowerAdapter` reading GPIO17 via `gpiozero` / DBus | ADR-003 |
| Wi-Fi management | `LinuxWiFiAdapter.ts` → `WiFiAdapter` using `nmcli` | ADR-010 |
| Bluetooth (A2DP + BLE) | `LinuxBluetoothAdapter.ts` → `BluetoothAdapter` using BlueZ DBus | ADR-010 |
| Vehicle bridge | Future `OBDWebSocketBridge` or CAN adapter calling `vehicleService.connectBridge()` + `updateTelemetry()` | ADR-011 |

The `pi/` directory already contains:
- `setup.sh` — installs Node 20, Chromium, cage, Plymouth, copies systemd units
- `systemd/spark-serve.service` — serves the built Vite app
- `systemd/spark-kiosk.service` — launches Chromium kiosk
- `systemd/spark-ignition.service` — runs `ignition_watch.py`
- `scripts/ignition_watch.py` — GPIO17 debounced ignition watcher with 3 s debounce
- `plymouth/spark/` — boot splash theme (requires manual placement of `logo.png`)

---

## 5. What Remains Intentionally Unimplemented

Per project scope constraints:

- **OBD-II / CAN communication** — No hardware yet. `VehicleService.connectBridge()` and `updateTelemetry()` are the correct entry points when a bridge exists.
- **Real Meteor 350 communication** — Not implemented. No hardware modification.
- **`piAdapter.ts`** — Platform HAL for Raspberry Pi. Swap point is ready in `platform/index.ts`.
- **`LinuxWiFiAdapter.ts`** — `WiFiService` has a `// Swap for LinuxWiFiAdapter on Pi` comment at the constructor.
- **`LinuxBluetoothAdapter.ts`** — `BluetoothService` has the corresponding comment.
- **Voice AI backend** — `VoiceService` is a stub; full AI arrives at Build 0.5.0.
- **GPS auto-location for weather** — `WeatherService.updateLocation()` exists; `NavigationService` is wired to call it but GPS depends on hardware.
- **Context engine** — `SparkContext` type and `VoiceService.ContextualQuery` are defined; full AI context engine is Build 0.5.0+.
- **Plymouth logo** — `pi/plymouth/spark/README.txt` documents that `logo.png` (96×96) must be manually placed.

---

## 6. Validation Commands

```bash
# Build (TypeScript check + Vite bundle)
npm run build
# Expected: exit 0, ✓ built in ~800ms, chunk size warning (pre-existing, MapLibre)

# Lint
npm run lint
# Expected: exit 0, one pre-existing SparkIcons.tsx warning (not an error)
```

Both commands were run and passed on 2026-08-09.

---

## 7. Architectural Risks Discovered

| Risk | Severity | Notes |
|------|----------|-------|
| `SparkDock` has a hardcoded `ITEMS` array duplicating `appRegistry` | Low | If a new app is added to `AppRegistry` with `showInDock: true`, `SparkDock` must be updated manually. In a future build, `SparkDock` should derive its items from `dockApps`. For Phase 1.1 this is unchanged to avoid dock redesign. |
| `BrowserMockBluetoothAdapter` and `BrowserMockWiFiAdapter` write directly to `localStorage` without going through `platform.storage` | Low | This is acceptable for mock/dev adapters that will be replaced entirely on Pi. The real Pi adapters will not use localStorage at all. |
| `GoogleAuthProvider` and `YouTubeMusicProvider` inject DOM nodes (`<script>`, `<div>`) into `document.body` directly | Low–Medium | These are external SDK requirements (Google Identity Services, YouTube IFrame API ToS). Not moveable to platform layer without wrapping the entire Google/YT SDK, which would be over-engineering. Documented as accepted. |
| ADR-013 is still marked "Proposed" | Low | The implementation described in ADR-013 is already in place (`GoogleAuthProvider` uses `platform.storage`, boot uses `serviceRegistry.areComplete()`). The ADR should be promoted to "Accepted". Not changed in this phase. |
| `AbortSignal.timeout()` in `MapLibreProvider.ts` — limited browser support | Low | Chrome 124+, not available on older Chromium builds. The Pi ships with the latest Chromium via `setup.sh`. Not a current risk. |
| `WeatherService` has hardcoded Rajahmundry coordinates in `setInterval` refresh | Low | When GPS becomes available via `platform.gps`, `NavigationService` will need to call `weatherService.updateLocation()`. The `setInterval` does not pick up location changes. Phase 0.4.0 work. |

---

## 8. Summary of Files Changed

| File | Change |
|------|--------|
| `src/core/osStore.ts` | Added `"vehicle"` to `AppId` union |
| `src/core/AppRegistry.ts` | Imported `VehicleApp`; added `vehicle` registry entry |
| `src/components/navigation/SparkDock.tsx` | Added Vehicle dock item |
| `src/services/providers/MockVehicleProvider.ts` | **New file** — extracted simulation logic |
| `src/services/VehicleService.ts` | Added `isDemo` field; delegated demo to `MockVehicleProvider`; removed inline simulation |
| `src/apps/vehicle/VehicleApp.tsx` | Added SIMULATION banner; demo-only disconnect button; reformatted JSX |
| `src/apps/home/RideStatusCard.tsx` | Added DEMO label when `state.isDemo` is true |
| `src/services/NavigationService.ts` | Fixed `initGps()` to use `platform.gps` instead of direct `navigator.geolocation` |
| `docs/PHASE-1-1-STABILIZATION.md` | **New file** — this document |

---

## 9. Recommended Next Task (Phase 2 Prerequisite Checklist)

Before proceeding to Phase 2, confirm:

- [ ] `piAdapter.ts` is written for at least `StorageAdapter` and `GpsAdapter`
- [ ] `VITE_TARGET=pi` build is tested on a real Raspberry Pi
- [ ] `LinuxWiFiAdapter.ts` wrapping `nmcli` is written and swapped into `WiFiService`
- [ ] `LinuxBluetoothAdapter.ts` wrapping BlueZ DBus is written and swapped into `BluetoothService`
- [ ] Plymouth `logo.png` is placed and the boot splash tested on device
- [ ] Chromium kiosk boot-to-ready time is measured on Pi hardware (ADR-005 gate: >8 s may require re-evaluation)
- [ ] ADR-013 promoted from "Proposed" to "Accepted"
- [ ] `SparkDock` refactored to derive items from `dockApps` (removes manual sync risk)

**Do not proceed to Phase 2 automatically.**
