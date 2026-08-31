# SPARK OS — Phase 2.0 / 2.1: Raspberry Pi Compatibility Design & Power Adapter

**Phase 2.0 date:** 2026-08-09 — Design and validation  
**Phase 2.1 date:** 2026-08-09 — PowerAdapter implemented  
**Phase 2.2 date:** 2026-08-09 — LinuxWiFiAdapter implemented  
**Phase 2.3 date:** 2026-08-09 — LinuxBluetoothAdapter implemented  
**Phase 2.4 date:** 2026-08-09 — LinuxGpsAdapter + stale watchdog implemented  
**Phase 2.5 date:** 2026-08-09 — LinuxDisplayAdapter implemented  
**Edition target:** SNR-350  
**Build target label:** `VITE_TARGET=pi`

---

## 1. Runtime Architecture

The Pi runtime is a static web app delivered through a local HTTP server, rendered in a
Chromium kiosk browser running inside the `cage` Wayland compositor. There is no native
process, no Tauri shell, no Electron wrapper. The application is exactly the same
React/TypeScript/Vite codebase — the only difference is which platform adapter is loaded
and the presence of Linux system services alongside it.

```
Physical layer          Motorcycle 12V rail → opto-isolated ignition sense → GPIO17
                                                                     ↑
OS / system layer       Raspberry Pi OS Lite (Bookworm, 64-bit)
                        systemd (spark-ignition.service, spark-serve.service,
                                 spark-kiosk.service, spark-power-bridge.service)
                        Plymouth (framebuffer splash before X/Wayland starts)
                        cage (Wayland compositor, single-application)
                        Chromium (kiosk mode, no chrome, no address bar)
                               ↑
Platform adapter layer  piAdapter.ts  ← IMPLEMENTED (Phase 2.1 — PowerAdapter only)
                        (PowerAdapter: done | Storage/Display/Network/GPS: browser stubs)
                               ↑
Service layer           VehicleService, WeatherService, NavigationService,
                        BluetoothService, WiFiService, AuthService,
                        MusicService, settingsService (unchanged)
                               ↑
Application layer       React + Vite SPA (unchanged)
                        served by: serve -s dist -l 4173
```

Three systemd services orchestrate the runtime:

| Service | Responsibility | After |
|---------|---------------|-------|
| `spark-serve.service` | Runs `serve -s dist -l 4173` as user `pi` | `network.target` |
| `spark-kiosk.service` | Runs `cage -- chromium-browser --kiosk … http://localhost:4173` | `spark-serve.service` |
| `spark-ignition.service` | Runs `ignition_watch.py` — GPIO17 debounce → `shutdown -h now` | `multi-user.target` |
| `spark-power-bridge.service` | Runs `pi/power-server.js` — exposes `/run/spark-power-state` at `localhost:4174/spark/power-state` | `spark-ignition.service` |


---

## 2. What `VITE_TARGET=pi` Currently Means

Defined in `.env.example`:
```
VITE_TARGET=pi   # for Raspberry Pi kiosk deployment
```

Checked in `platform/index.ts`:
```typescript
export const platform: PlatformCapabilities =
  (import.meta.env.VITE_TARGET as string) === "pi"
    ? piPlatform      // Phase 2.1: PowerAdapter is Pi-specific; others are browser stubs
    : browserPlatform;
```

**Current reality (Phase 2.1):** `VITE_TARGET=pi` loads `piPlatform` from `piAdapter.ts`.
The `PowerAdapter` is fully Pi-specific. Storage, Display, Network, and GPS adapters
forward to `browserPlatform` stubs until their Pi implementations are written in
subsequent phases. Vite tree-shakes the unused branch at build time — the Pi adapter code
is absent from browser builds and vice-versa (verified by bundle inspection).


---

## 3. Adapter Architecture

### 3.1 Platform Adapter Map

```
SPARK Service / Shell
        ↓
platform/types.ts interface
        ↓
platform/index.ts (selects adapter based on VITE_TARGET)
        ↓
browser-dev              OR       raspberry-pi
browserAdapter.ts                 piAdapter.ts (NOT YET WRITTEN)
```

Full mapping of every adapter interface to its browser and Pi implementations:

| Interface | Browser (exists) | Pi (not yet written) |
|-----------|-----------------|---------------------|
| `StorageAdapter` | `window.localStorage` under `spark:*` namespace | JSON file on filesystem, e.g. `/home/pi/spark-os/data/spark-storage.json` |
| `PowerAdapter` | `window.addEventListener("beforeunload")` | Read `/run/spark-power-state` written by `ignition_watch.py` |
| `DisplayAdapter` | No-op stubs | Write `/sys/class/backlight/*/brightness` (if backlight driver present) |
| `NetworkAdapter` | `navigator.onLine` + `window.addEventListener("online"/"offline")` | `nmcli` or NetworkManager DBus |
| `GpsAdapter` | `navigator.geolocation.watchPosition()` | `gpsd` socket (`/run/gpsd.sock` or TCP `127.0.0.1:2947`) |

### 3.2 Provider Adapter Map

These are not part of `platform/types.ts` but follow the same swap pattern:

| Interface | Browser (exists) | Pi (not yet written) |
|-----------|-----------------|---------------------|
| `BluetoothAdapter` | `BrowserMockBluetoothAdapter` or `WebBluetoothAdapter` | `LinuxBluetoothAdapter` via BlueZ D-Bus or `bluetoothctl` |
| `WiFiAdapter` | `BrowserMockWiFiAdapter` | `LinuxWiFiAdapter` via `nmcli` |


---

## 4. Adapter Design Specifications

### 4.1 StorageAdapter — Pi

**Responsibility:** Persist and retrieve SPARK-namespaced key/value data across power cycles.

**Inputs:** string key, serialisable value (any JSON-compatible type)  
**Outputs:** `Promise<T | null>` for get, `Promise<void>` for set/remove/clear  
**Lifecycle:** Stateless reads/writes. No explicit init required. The data directory must
exist before the first write; `piAdapter.ts` should create it if absent.

**Failure behaviour:**
- If the file cannot be read (missing, corrupt JSON), `get()` returns `null` — same contract as localStorage returning null for missing keys.
- If a write fails (disk full, permission error), the error is thrown. Callers (services) must handle this.
- `clear()` deletes all `spark:*` keys, which is the factory reset path. On Pi this means
  clearing the in-memory cache and overwriting the file with `{}`.

**Offline behaviour:** Not applicable — storage is local and has no network dependency.

**Implementation boundary decision:**  
A single JSON file (`spark-storage.json`) is sufficient for Phase 2. The current
`StorageAdapter` interface (`get/set/remove/clear`) maps exactly onto a JSON object with
no schema changes needed. An in-memory cache avoids redundant disk reads on every
`get()` call.

```
CONFIRMED: StorageAdapter interface requires no change for Pi.
```

### 4.2 PowerAdapter — Pi  ✅ IMPLEMENTED (Phase 2.1)

**Responsibility:** Notify the application when the ignition-off shutdown signal is received.

**Linux dependency:** `/run/spark-power-state` — a plain-text file written by
`pi/scripts/ignition_watch.py` (running as `spark-ignition.service`).

**File format:**
```
on            — ignition is active, system running normally
shutting-down — ignition-off confirmed after 3 s debounce, shutdown in progress
```
The file is absent if `ignition_watch.py` is not running. The adapter treats absence
as `"unavailable"` — a safe unknown that is never fabricated as either on or off.

**Why an HTTP bridge (`pi/power-server.js`):**
The SPARK OS application runs inside the Chromium renderer process. Browser-context
JavaScript has no access to the Linux filesystem (`fs` module is not available).
`pi/power-server.js` is a zero-dependency Node.js HTTP server (Node 20 is already
installed by `setup.sh`) that reads the status file and exposes it at
`http://127.0.0.1:4174/spark/power-state`. The Pi adapter polls this endpoint.

**Endpoint:** `GET http://127.0.0.1:4174/spark/power-state`  
**Response:** `{ "state": "on" | "shutting-down" | "suspended" | "unavailable" }`

**Poll interval:** 1000 ms — fast enough to catch the 3 s debounce window in
`ignition_watch.py` before `shutdown -h now` fires.

**Inputs:** none (reads state via HTTP poll)  
**Outputs:** `onShutdownSignal(cb)` fires when state transitions to `"shutting-down"`;
`getState()` returns last-polled `PowerState` synchronously.

**Lifecycle:**
- Polling only runs while at least one `onShutdownSignal` subscriber is registered.
- Returns unsubscribe function; polling stops when subscriber count reaches zero.
- `bootManager.ts` subscribes once on boot and never unsubscribes (session lifetime).

**Failure behaviour:**
- Bridge server unreachable → `fetchPowerState()` returns `"unavailable"` → no callback fired.
- File absent or malformed → bridge returns `{ state: "unavailable" }` → same as above.
- Never crashes the application. Never fabricates `"on"` or `"shutting-down"`.

**Testability:**
`createPiPowerAdapter(pollFn?)` accepts an optional `pollFn` override, allowing the
entire adapter to be exercised with a custom poll function without Pi hardware.

**Files:**
- `src/platform/piAdapter.ts` — `createPiPowerAdapter()` + `piPlatform` bundle
- `pi/power-server.js` — Node.js HTTP bridge (zero npm dependencies)
- `pi/systemd/spark-power-bridge.service` — systemd unit for the bridge

**Consumer:** `bootManager.ts` subscribes via `platform.power.onShutdownSignal()` and
emits `eventBus.emit("power:state-changed", { state: "shutting-down" })` so any future
UI component (e.g. a shutdown overlay) can react without coupling to the platform layer.

---

### 4.3 DisplayAdapter — Pi

**Responsibility:** Control screen brightness. Wake the display from sleep.

**Inputs:** `setBrightness(level: number)` where `level` is 0.0–1.0  
**Outputs:** `getBrightness()` returns current level. `wake()` turns the screen on.  
**Lifecycle:** Stateless. Reads and writes the backlight sysfs path on each call.

**Failure behaviour:** If `/sys/class/backlight/` is absent (no backlight driver, HDMI
display without backlight control), all methods are no-ops. This is acceptable — most
HDMI screens do not support software brightness control.

**NOT YET VERIFIED:** Whether the target display hardware exposes a backlight sysfs node.
The `piAdapter.ts` implementation should detect the path at init time and gracefully
fall back to no-ops if absent.

---

### 4.4 NetworkAdapter — Pi

**Responsibility:** Report whether the device is connected to a network, and notify on changes.

**Inputs:** None  
**Outputs:** `getState()` → `"connected" | "disconnected" | "connecting"`, `getSSID()` → string | null  
**Lifecycle:** Subscribe/unsubscribe model. On Pi, polls `nmcli -t -f STATE general` at 5 s
interval, or listens to NetworkManager via D-Bus.

**Failure behaviour:** If `nmcli` is unavailable, returns `"connected"` (assume network is
up rather than degrading all services unnecessarily). Log a warning.

**Note:** `getSSID()` on the browser returns a simulated SSID. On Pi it runs
`nmcli -t -f ACTIVE-CONNECTION,DEVICE con show --active` to extract the real SSID.

---

### 4.5 Wi-Fi (WiFiAdapter) — Linux  ✅ IMPLEMENTED (Phase 2.2)
**Architecture:**
```
SPARK UI (SettingsApp / WiFiService)
         ↓  WiFiAdapter interface
LinuxWiFiAdapter.ts  (Chromium renderer)
         ↓  fetch() over localhost
pi/wifi-server.js    (Node.js system service, port 4175)
         ↓  execFile("nmcli", [...args])  — no shell interpolation
nmcli → NetworkManager
```

**HTTP bridge endpoints** (`http://127.0.0.1:4175`):

| Method | Endpoint | nmcli command |
|--------|----------|--------------|
| GET | `/spark/wifi/state` | `nmcli radio wifi` + `nmcli -t -f ACTIVE,SSID,BSSID,SIGNAL,SECURITY,FREQ dev wifi` |
| GET | `/spark/wifi/scan` | `nmcli -t -f SSID,BSSID,SIGNAL,SECURITY,FREQ dev wifi list --rescan yes` |
| GET | `/spark/wifi/saved` | `nmcli -t -f NAME,TYPE,DEVICE con show` |
| POST | `/spark/wifi/power` | `nmcli radio wifi on\|off` |
| POST | `/spark/wifi/connect` | `nmcli dev wifi connect <ssid> [ifname <iface>] [password <pwd>]` |
| POST | `/spark/wifi/disconnect` | `nmcli dev disconnect <iface>` |
| POST | `/spark/wifi/forget` | `nmcli con delete <ssid>` |

**nmcli output format:** All read commands use `-t` (terse) and `-f` (field selection) for machine-parseable output independent of locale or terminal width.

**Security:**
- Passwords sent in POST body JSON only — never in URLs, never logged.
- `execFile` (not shell `exec`) for all nmcli calls — arguments are array elements, not a shell string. Shell injection is impossible regardless of SSID or password content.
- Error messages from nmcli are sanitised in the bridge before returning to the client.
- Bridge listens on `127.0.0.1` only — not reachable from outside the Pi.

**Error handling:**
- `nmcli unavailable` → `getAdapterState()` returns `"unavailable"`, no crash.
- `scan failure` → throws; `WiFiService.scan()` catches and resets state to `"on"`.
- `connect failure` → throws with safe message; `WiFiService.connect()` sets `state.error`.
- `forget non-existent network` → treated as success (already forgotten).
- Bridge unreachable → `getSavedNetworks()` returns `[]`; mutations throw with safe message.
- Timeouts: scan 12 s, mutations 8 s, read-only queries 5 s.

**Testability:** `LinuxWiFiAdapter` constructor accepts an optional `fetch` override, allowing the full adapter to be exercised against a mock HTTP server without Pi hardware.

**Adapter selection:** `WiFiService` constructor uses `import.meta.env.VITE_TARGET`:
- `"pi"` → `new LinuxWiFiAdapter()`
- anything else → `new BrowserMockWiFiAdapter()`

Vite inlines this constant at build time and tree-shakes the unused adapter. Verified:
- Browser bundle: contains `BrowserMockWiFi`, does **not** contain `4175` or `spark/wifi/`.
- Pi bundle: contains `127.0.0.1:4175/spark/wifi`, does **not** contain `BrowserMockWiFi`.

**onStateChange polling:** Polls `/spark/wifi/state` every 3 s while subscribers are registered. Zero overhead when no listeners are active.

**NOT YET VALIDATED ON REAL PI HARDWARE.**  
Software dependency: `NetworkManager` + `nmcli` must be installed (`nmcli --version`).

---

### 4.6 GpsAdapter — Pi

**Responsibility:** Provide real-time GPS coordinates from the physical GPS source.

**Inputs:** None  
**Outputs:** `getCoordinates()` → `GpsCoordinates | null`, `onLocationChange(cb)` subscription  
**Lifecycle:** Connects to `gpsd` daemon on init. Unsubscribes / disconnects on cleanup.

**Failure behaviour:** If `gpsd` is unavailable, `getCoordinates()` returns null and no
callbacks fire. `NavigationService` degrades gracefully — `gpsAvailable: false`, map still
works, destinations still searchable. This matches the current browser behaviour when
geolocation permission is denied.

See Section 6 (GPS Decision) for the full GPS source analysis.


---

## 5. Storage Decision

**Question:** Can the existing `StorageAdapter` contract support both browser and Pi
persistence without changing the application or service layer?

**Answer: Yes, confirmed.** The interface is:
```typescript
interface StorageAdapter {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
}
```

This maps cleanly onto:
- Browser: `localStorage.getItem/setItem/removeItem` (already implemented)
- Pi: read/write a JSON file (`/home/pi/spark-os/data/spark-storage.json`)

Both are async by contract (Promise-returning), so the Pi implementation's file I/O
fits without any interface change.

**Recommendation:** Use a single JSON file with an in-memory Map cache:
1. On first access, read the entire file into a `Map<string, unknown>`.
2. `get()` reads from the in-memory map (sync, wrapped in Promise for interface compliance).
3. `set()` / `remove()` update the map then write the whole file (atomic write via temp file + rename).
4. `clear()` empties the map and deletes or overwrites the file with `{}`.

**No database, no new dependencies.** Node.js `fs/promises` (`readFile`, `writeFile`) is
sufficient and already available in the build environment.

**Caveat:** The Pi adapter runs inside a Chromium renderer process (not Node.js). It does
not have direct filesystem access via `fs`. The `StorageAdapter` on Pi must therefore use
one of:
- `localStorage` (available in Chromium/cage — simplest path, already works)
- A small local HTTP endpoint on the Pi that the browser calls for persistent storage

**DECISION:** For Phase 2, the Pi `StorageAdapter` should use `localStorage` — it works
identically in Chromium/cage as in desktop Chrome. The value of the Pi adapter is in the
other four interfaces (Power, GPS, Display, Network), not in storage. Re-implementing
storage as filesystem adds complexity with no benefit while Chromium is the runtime.

The `clear()` / factory-reset correctness concern from ADR-013 (auth tokens surviving reset)
is addressed by ADR-013's fix (auth tokens now routed through `platform.storage`) — not by
changing the storage backend.

```
CONFIRMED: Pi StorageAdapter = localStorage (same as browser adapter).
           No new implementation needed for storage.
           piAdapter.ts storage section is a copy of browserAdapter.ts storage section.
```


---

## 6. GPS Decision

**Question:** What GPS source should the Pi runtime support?

### 6.1 GPS Source Options Compared

| Source | Mechanism | Pros | Cons | Verdict |
|--------|-----------|------|------|---------|
| Browser `navigator.geolocation` | Already implemented (in `browserAdapter.ts`) | Zero new code, works now in Chromium/cage | Accuracy varies, requires browser permission prompt in Chromium kiosk on first use, does not work if Chromium has no location permission | Use for browser-dev and as fallback only |
| USB GPS module (e.g. u-blox) | `gpsd` reads NMEA from `/dev/ttyUSBx`, exposes JSON socket | High accuracy, dedicated hardware, established Pi ecosystem | Requires hardware, `gpsd` daemon, JSON socket client | Recommended future implementation |
| Bluetooth GPS (paired BT puck) | BT SPP profile → `rfcomm` → `gpsd` NMEA input | No USB port used | Requires BT pairing step, higher latency | Possible but more complex setup |
| Phone-provided GPS (tethering) | Phone shares GPS via app (e.g. GPS over Wi-Fi) | No extra hardware | Non-standard, fragile, phone dependency | Not recommended |
| `gpsd` on Pi (any source) | `gpsd` normalises all GPS sources behind a single TCP/Unix socket | Source-agnostic, exposes JSON protocol (GPSD protocol), mature | Requires `gpsd` installed and running | Correct implementation boundary |

### 6.2 Implementation Boundary Decision

The correct boundary for the `GpsAdapter` on Pi is **`gpsd`**, regardless of which
physical GPS source is connected. `gpsd` is the standard Linux GPS multiplexer and supports
USB GPS, serial GPS, Bluetooth GPS, and NMEA replay — the adapter does not need to change
when the physical source changes.

**The Pi `GpsAdapter` implementation connects to `gpsd` via its TCP JSON socket
(`localhost:2947`) and translates `TPV` (Time-Position-Velocity) reports into
`GpsCoordinates` objects.**

**This is a future implementation decision, not a validated fact.** The specific Pi
hardware and GPS module have not been selected. The boundary (gpsd) is confirmed;
the hardware and the actual gpsd socket implementation are not yet written.

### 6.3 What `GpsCoordinates` requires from gpsd

```typescript
interface GpsCoordinates {
  latitude:  number;      // gpsd TPV.lat
  longitude: number;      // gpsd TPV.lon
  accuracy:  number;      // gpsd TPV.eph (estimated horizontal position error)
  heading:   number | null; // gpsd TPV.track (course over ground, degrees)
  speed:     number | null; // gpsd TPV.speed (m/s)
  altitude:  number | null; // gpsd TPV.alt
}
```

All six fields are available in a standard `gpsd` TPV response. No interface change needed.

```
CONFIRMED: GpsAdapter interface requires no change for Pi.
NOT YET VERIFIED: gpsd is installed and configured on the target Pi.
NOT YET VERIFIED: specific GPS hardware module.
```


---

## 7. Wi-Fi and Bluetooth — Linux Implementation Boundary

### 7.1 Wi-Fi

```
SPARK (WiFiService)
        ↓
WiFiAdapter interface  (src/services/providers/WiFiAdapter.ts)
        ↓
BrowserMockWiFiAdapter  ← current dev implementation
LinuxWiFiAdapter        ← future Pi implementation
        ↓
NetworkManager via nmcli
```

**Confirmed interface methods and their Linux implementation:**

| `WiFiAdapter` method | `nmcli` command |
|----------------------|----------------|
| `getAdapterState()` | `nmcli radio wifi` → enabled/disabled |
| `setPower(on)` | `nmcli radio wifi on/off` |
| `scan()` | `nmcli -t -f SSID,BSSID,SIGNAL,SECURITY,FREQ dev wifi list --rescan yes` |
| `connect(ssid, pwd)` | `nmcli dev wifi connect <ssid> password <pwd>` |
| `disconnect()` | `nmcli dev disconnect <iface>` |
| `getConnectedNetwork()` | `nmcli -t -f ACTIVE,SSID,SIGNAL dev wifi` filtered for ACTIVE=yes |
| `getSavedNetworks()` | `nmcli -t -f NAME,TYPE con show` filtered for wifi type |
| `forgetNetwork(ssid)` | `nmcli con delete <ssid>` |
| `onStateChange(cb)` | Poll every 3 s or monitor `nmcli monitor` output |

**NOT YET IMPLEMENTED.** Design is clear; implementation awaits Pi hardware.

### 7.2 Bluetooth

```
SPARK (BluetoothService)
        ↓
BluetoothAdapter interface  (src/services/providers/BluetoothAdapter.ts)
        ↓
BrowserMockBluetoothAdapter / WebBluetoothAdapter  ← current dev implementations
LinuxBluetoothAdapter                               ← future Pi implementation
        ↓
BlueZ via bluetoothctl (shell commands) or D-Bus (org.bluez)
```

**Confirmed interface methods and their Linux implementation:**

| `BluetoothAdapter` method | BlueZ mechanism |
|--------------------------|----------------|
| `getAdapterState()` | `bluetoothctl show` → PoweredOn/Off |
| `setPower(on)` | `bluetoothctl power on/off` |
| `startScan(cb)` | `bluetoothctl scan on` + parse output |
| `stopScan()` | `bluetoothctl scan off` |
| `pair(addr)` | `bluetoothctl pair <addr>` |
| `unpair(addr)` | `bluetoothctl remove <addr>` |
| `connect(addr)` | `bluetoothctl connect <addr>` |
| `disconnect(addr)` | `bluetoothctl disconnect <addr>` |
| `getPairedDevices()` | `bluetoothctl paired-devices` |
| `getConnectedDevices()` | `bluetoothctl info <addr>` for each paired device |
| `onStateChange(cb)` | Poll every 2 s or use `bluetoothctl monitor` |

**Key difference from Web Bluetooth:** `LinuxBluetoothAdapter` via BlueZ supports
Bluetooth Classic (A2DP audio profiles) as well as BLE. `WebBluetoothAdapter` only
supports BLE. A2DP audio output is only possible on Pi via BlueZ.

**NOT YET IMPLEMENTED.** Design is clear; implementation awaits Pi hardware.


---

## 8. Display Compatibility Audit

### 8.1 What the SPARK UI requires from a display

| Requirement | Source | Pi compatible? |
|-------------|--------|---------------|
| Colour display | `VehicleShell` wallpaper, CSS variables, SVG icons | Yes — any HDMI or DSI display |
| Minimum width ~600 px | CSS uses `clamp()`, `svh`, flex/grid layouts | Yes — any 7"+ display |
| Touch input | Dock tap, app buttons, map interactions | Yes — capacitive touchscreen (USB or DSI HID) |
| No keyboard required | All inputs are touch/click | Yes |
| Fullscreen, no chrome | `--kiosk` Chromium flag in `spark-kiosk.service` | Yes — confirmed in systemd config |
| `100dvh` / `100dvw` viewport | `App.tsx` root element | Yes — kiosk mode fills the display |
| `backdropFilter: blur()` | `SparkDock`, `SparkStatusBar` | Yes — GPU compositing in Chromium |
| CSS custom properties (`var(--spark-*)`) | All components | Yes — Chromium supports fully |
| `useSyncExternalStore` (React 18+) | All hooks | Yes — React 19 used |
| `AbortSignal.timeout()` | `MapLibreProvider` OSRM fetch | Yes — Chromium 124+ (Pi OS Bookworm ships Chromium 124+) |
| Web Bluetooth API | `WebBluetoothAdapter` | **Partially** — Web Bluetooth is available in Chromium but is disabled by default in kiosk mode. Pi uses `LinuxBluetoothAdapter` instead |

### 8.2 Resolution assumptions

The UI uses `clamp()`, `svh/svw`, and CSS grid — it adapts to any display width from
approximately 480 px to 1920 px. No fixed pixel assumptions exist in the code.

```
NOT YET VERIFIED: specific display resolution and touch driver on target Pi hardware.
CONFIRMED: UI layout will adapt without code changes.
```

### 8.3 Orientation

The UI is designed for landscape orientation (status bar top, dock bottom). No portrait
mode is implemented. Kiosk mode locks orientation to whatever the display reports at boot.

### 8.4 Brightness control

The `DisplayAdapter.setBrightness()` stub exists. The Pi implementation writes to
`/sys/class/backlight/*/brightness` if the sysfs path exists. HDMI displays generally do
not expose this path; DSI displays (e.g. official Pi touchscreen) do.

```
NOT YET VERIFIED: whether the target display supports sysfs brightness control.
```

### 8.5 Browser APIs that do NOT require adaptation

The following browser APIs used by providers are fully available in Chromium/cage on Pi:
- `fetch()` — standard
- `document.createElement` / `document.body.appendChild` — standard DOM
- `window.YT` (YouTube IFrame API) — works in Chromium with internet access
- `window.google.accounts.id` (Google Identity Services) — works in Chromium
- `localStorage` — available in Chromium kiosk/cage
- CSS `backdrop-filter: blur()` — GPU-accelerated in Chromium


---

## 9. Confirmed Facts vs Unverified Assumptions

### 9.1 CONFIRMED (evidence in codebase or documentation)

| Fact | Evidence |
|------|---------|
| `VITE_TARGET=pi` flag is defined and checked in `platform/index.ts` | `platform/index.ts` |
| `VITE_TARGET=pi` now loads `piPlatform` (not `browserPlatform`) | Phase 2.1 implementation |
| `piAdapter.ts` exists and exports `piPlatform` | Phase 2.1 implementation |
| `piPlatform.power` is a Pi-specific `createPiPowerAdapter()` instance | Phase 2.1 implementation |
| `piPlatform` stubs Storage/Display/Network/GPS as `browserPlatform.*` | Phase 2.1 implementation |
| Pi build (`VITE_TARGET=pi`) contains `4174`, `power-state`, `raspberry-pi` | Bundle inspection verified |
| Browser build (`VITE_TARGET=browser`) contains none of those strings | Bundle inspection verified |
| Both builds exit 0 on `npm run build` | Verified |
| `platform.power.onShutdownSignal()` is now called in `bootManager.ts` | Phase 2.1 implementation |
| Shutdown signal emits `"power:state-changed"` on the event bus | Phase 2.1 implementation |
| `LinuxWiFiAdapter` is used when `VITE_TARGET=pi` (verified by bundle inspection) | Phase 2.2 implementation |
| `BrowserMockWiFiAdapter` is used when `VITE_TARGET=browser` (verified by bundle inspection) | Phase 2.2 implementation |
| Pi bundle contains `127.0.0.1:4175/spark/wifi`, browser bundle does not | Bundle inspection verified |
| All 7 `WiFiAdapter` interface methods implemented in `LinuxWiFiAdapter` | Phase 2.2 implementation |
| Wi-Fi passwords never logged, never in URLs, passed via POST body + execFile args | Phase 2.2 implementation |
| `LinuxBluetoothAdapter` is used when `VITE_TARGET=pi` (verified by bundle inspection) | Phase 2.3 implementation |
| Browser adapters used when `VITE_TARGET=browser` — `4176` absent from browser bundle | Bundle inspection verified |
| Pi bundle contains `http://127.0.0.1:4176/spark/bt`, browser bundle does not | Bundle inspection verified |
| All 11 `BluetoothAdapter` interface methods implemented in `LinuxBluetoothAdapter` | Phase 2.3 implementation |
| MAC address validated client-side + server-side before any bluetoothctl call | Phase 2.3 implementation |
| Scan uses long-lived child process + poll pattern; scan results not fabricated | Phase 2.3 implementation |
| `GpsCoordinates.timestamp: number` added to platform interface | Phase 2.4 implementation |
| `LinuxDisplayAdapter` used when `VITE_TARGET=pi` — `4178` present in Pi bundle | Phase 2.5 + bundle inspection |
| Browser bundle: `4178`, `spark/display`, `sysfs` all absent | Bundle inspection verified |
| `osStore.setBrightness` now calls `platform.display.setBrightness()` | Phase 2.5 implementation |
| Bridge: `{available:false}` when no backlight device — no crash | Live bridge test validated |
| Bridge: `{ok:false, error:...}` when POST with no backlight device | Live bridge test validated |
| Backlight discovery: reads `/sys/class/backlight/` at startup, no hardcoded path | Phase 2.5 implementation |
| Brightness clamped to [0, maxBrightness] before write, invalid values rejected | Bridge logic validation (17/17) || `browserAdapter.ts` GPS adapter supplies `timestamp: Date.now()` on every fix | Phase 2.4 implementation |
| `LinuxGpsAdapter` polls `localhost:4177/spark/gps/location` every 1 s | Phase 2.4 implementation |
| `piAdapter.ts` uses `LinuxGpsAdapter` when `VITE_TARGET=pi` (import.meta.env guard) | Phase 2.4 implementation |
| Pi bundle: `4177` and `spark/gps` present; browser bundle: both absent | Bundle inspection verified |
| `NavigationService` stale watchdog: `GPS_STALE_MS = 3000`, sets `gpsAvailable: false` | Phase 2.4 implementation |
| Stale fix suppressed at bridge level (STALE_MS=3000, receivedAt tracking) | Phase 2.4 bridge validation |
| `gps-server.js` starts, serves `{available:false}` when gpsd absent, stays localhost-only | Live bridge test validated |
| TPV timestamp fallback: ISO parse failure → `Date.now()` | Bridge logic validation passed |
| accuracy derivation: `sqrt(epx²+epy²)`, fallback 50 m when estimates absent | Bridge logic validation passed || All 5 platform interface contracts (`StorageAdapter`, `PowerAdapter`, `DisplayAdapter`, `NetworkAdapter`, `GpsAdapter`) are fully defined | `platform/types.ts` |
| `browserAdapter.ts` implements all 5 interfaces for browser dev | `platform/browserAdapter.ts` |
| `ignition_watch.py` debounces GPIO17 and writes `/run/spark-power-state` | `pi/scripts/ignition_watch.py` |
| `BluetoothAdapter` and `WiFiAdapter` provider interfaces are fully defined | `providers/BluetoothAdapter.ts`, `providers/WiFiAdapter.ts` |
| `LinuxBluetoothAdapter` and `LinuxWiFiAdapter` are named in comments and ADR-010 | `providers/BluetoothAdapter.ts` header, `providers/WiFiAdapter.ts` header, ADR-010 |
| `setup.sh` installs Node 20, Chromium, cage, Plymouth, gpiozero | `pi/setup.sh` |
| `spark-kiosk.service` uses cage + Chromium `--kiosk` | `pi/systemd/spark-kiosk.service` |
| `spark-serve.service` uses `serve -s dist -l 4173` | `pi/systemd/spark-serve.service` |
| Plymouth spark theme is defined with pulse animation | `pi/plymouth/spark/spark.script` |
| Plymouth theme requires manual `logo.png` placement | `pi/plymouth/spark/README.txt` |
| All 5 platform interfaces can be satisfied by Pi implementations without changing any service or app code | Verified by examining every service's `platform.*` call |
| `StorageAdapter` can use `localStorage` on Pi (same as browser) | See Section 5 |
| `GpsAdapter` interface maps exactly to `gpsd` TPV response fields | See Section 6.3 |
| The SPARK UI uses no fixed pixel dimensions — adapts to any display | CSS audit in Section 8 |
| `AbortSignal.timeout()` is available in Chromium 124+ (Pi OS Bookworm) | Section 8.1 |
| ADR-013 is now Accepted (implementation complete, status updated) | Phase 2.0 Task 9 |
| SparkDock now derives items from `dockApps` — no manual sync risk | Phase 2.0 Task 10 |

### 9.2 NOT YET VERIFIED (requires hardware or runtime testing)

| Assumption | Risk if wrong | Mitigation |
|------------|--------------|-----------|
| Raspberry Pi hardware is available | Blocks all hardware testing | Stated as Phase 2.0 design-only |
| Target display resolution and touch driver | UI may not render correctly | Test at first Pi bring-up |
| Target display supports sysfs brightness | Brightness control silently broken | Detect and no-op gracefully |
| `gpsd` is the GPS daemon used | GPS adapter will be wrong | Selected as boundary, not final |
| Specific GPS hardware module | gpsd config varies by device | Document when hardware is chosen |
| Chromium kiosk cold boot time on real Pi | May exceed 8 s ADR-005 trigger | Measure at first boot; revisit WPE if needed |
| `cage` Wayland compositor version on Pi OS Bookworm | May have incompatibilities | Test at first boot |
| `localStorage` durability in cage/Chromium across hard power cycles | Auth session may not persist | Test by pulling power mid-session |
| `navigator.geolocation` permission prompt behaviour in Chromium kiosk | May block GPS until manually accepted | Test; may need `--unsafely-treat-insecure-origin-as-secure` flag |
| NetworkManager is the Wi-Fi manager on target Pi OS | `nmcli` calls will fail if not present | Verify before writing `LinuxWiFiAdapter` |
| BlueZ version and `bluetoothctl` availability on target Pi OS | Bluetooth adapter will fail | Verify before writing `LinuxBluetoothAdapter` |


---

## 10. Hardware Dependencies

The following hardware items are required for a production Pi deployment. None are assumed
to be available at this phase.

| Component | Required for | Specification / Notes |
|-----------|-------------|----------------------|
| Raspberry Pi board | Everything | Pi 4B (2 GB min) or Pi 5 recommended for Chromium headroom |
| Display | Kiosk UI | 7"–10" capacitive touchscreen, landscape, HDMI or DSI |
| microSD card | OS + build | 16 GB minimum (32 GB recommended) |
| Power supply | Motorcycle wiring | 12V → 5V USB-C regulator with ignition sense tap; supercap or mini-UPS for clean shutdown |
| Ignition sense circuit | `ignition_watch.py` GPIO17 | Opto-isolator (e.g. PC817) between bike's 12V ignition rail and GPIO17; never wire 12V directly to Pi GPIO |
| GPS module | `GpsAdapter` (Pi) | USB or serial NMEA GPS (e.g. u-blox 7/8 series); or Bluetooth GPS puck |
| Wi-Fi | `LinuxWiFiAdapter`, map tiles, weather, music | Built-in Pi Wi-Fi OR USB Wi-Fi adapter. Pi 4/5 has 2.4/5 GHz built-in |
| Bluetooth | `LinuxBluetoothAdapter`, A2DP audio | Built-in Pi BT OR USB BT adapter. Pi 4/5 has BT 5.0 built-in |
| Audio output | Music (A2DP/3.5mm) | Pi 3.5mm jack + amp, or BT A2DP speaker/helmet audio |
| Enclosure / mount | Physical installation | Not a software dependency |


---

## 11. Software Dependencies

All software dependencies are already specified in `pi/setup.sh`. Listed here for clarity.

| Package | Purpose | Install command |
|---------|---------|----------------|
| Node.js 20 | Build + `serve` runtime | NodeSource setup script |
| `chromium-browser` | Kiosk renderer | `apt-get install chromium-browser` |
| `cage` | Wayland compositor (single-app kiosk) | `apt-get install cage` |
| `plymouth` + `plymouth-themes` | Boot splash before Chromium starts | `apt-get install plymouth plymouth-themes` |
| `python3-pip` | Install gpiozero | `apt-get install python3-pip` |
| `gpiozero` | GPIO access for ignition watcher | `pip3 install gpiozero` |
| `serve` | Static file server for `dist/` | `sudo npm install -g serve` |
| **Future:** `gpsd` | GPS daemon for USB/serial/BT GPS | `apt-get install gpsd gpsd-clients` |
| **Future:** `python3-gps` or `gpsd-py3` | gpsd Python/Node client library | `pip3 install gpsd-py3` or `npm install node-gpsd` |
| **Future:** NetworkManager | Wi-Fi management via `nmcli` | Usually pre-installed on Pi OS; verify |
| **Future:** BlueZ | Bluetooth stack | `apt-get install bluez` (usually pre-installed) |
| **Future:** PipeWire or PulseAudio | A2DP Bluetooth audio routing | `apt-get install pipewire pipewire-audio` |


---

## 12. Deployment Sequence

The sequence below assumes hardware is available and Pi OS Lite (Bookworm, 64-bit) is flashed.

```
1. Flash Pi OS Lite (Bookworm 64-bit) to microSD
2. Enable SSH, set hostname, configure Wi-Fi credentials in Pi Imager or raspi-config
3. Boot Pi, connect via SSH
4. Clone or scp SPARK OS repo to /home/pi/spark-os
5. Place logo.png (96×96 PNG) into pi/plymouth/spark/
6. Run: cd /home/pi/spark-os && chmod +x pi/setup.sh && ./pi/setup.sh
   (This installs Node, Chromium, cage, Plymouth, gpiozero, builds the app,
    installs serve, enables systemd services, installs Plymouth theme)
7. Create .env from .env.example, set VITE_TARGET=pi
8. Run: npm run build  (produces dist/ for the Pi target)
9. Wire ignition-sense opto-isolator circuit to GPIO17 (see ignition_watch.py comments)
10. Reboot and verify:
    - Plymouth splash appears
    - spark-serve starts successfully (check: systemctl status spark-serve)
    - spark-kiosk starts and Chromium fills the screen
    - SPARK boot animation plays
    - Home screen appears
    - All N/A vehicle metrics (expected — no OBD bridge)
    - Connect Demo Mode works
    - Settings → Wi-Fi scan shows real networks (requires LinuxWiFiAdapter)
    - Settings → Bluetooth scan shows real devices (requires LinuxBluetoothAdapter)
11. Test ignition-off: simulate GPIO17 going low, verify clean shutdown after 3 s
```

**Note:** Steps 7–8 are only needed if `piAdapter.ts` is implemented and `VITE_TARGET=pi`
produces meaningfully different behaviour. Until then, `VITE_TARGET=browser` produces a
functionally identical build.


---

## 13. Test Plan

### 13.1 Before first Pi boot (can run now, browser-only)

| Test | Method | Pass criteria |
|------|--------|--------------|
| Build with `VITE_TARGET=pi` | `VITE_TARGET=pi npm run build` | `exit 0`, same bundle as browser build |
| Lint | `npm run lint` | `exit 0`, no new errors |
| VehicleApp reachable via dock | Manual browser test | Vehicle tab appears, shows disconnected state |
| Demo mode | Click "Connect Demo Mode" | SIMULATION banner visible, data populates, no N/A values after ~2 s |
| Disconnect demo | Click "Disconnect Demo" | All values return to N/A |
| Weather offline | Disable network, reload | Last reading preserved or "Unavailable" — no blank screen |
| Navigation offline | Disable network, open Maps | Map shows offline state, recent destinations still listed |

### 13.2 First Pi boot (hardware required)

| Test | Method | Pass criteria |
|------|--------|--------------|
| Plymouth splash | Boot and watch HDMI output | Spark pulse animation plays before Chromium starts |
| kiosk fills display | Visual check | No window chrome, no taskbar |
| Touch input works | Tap dock items | Apps navigate correctly |
| Boot timing | `systemd-analyze` | Total boot-to-interactive < 20 s (ADR-005 trigger: >8 s for Chromium alone) |
| Hard power cut | Disconnect 5V mid-session | Filesystem not corrupted on next boot |
| Ignition-off shutdown | Simulate GPIO17 → low | System shuts down within ~5 s of signal, clean unmount |
| localStorage persistence | Set settings, reboot | Settings survive reboot |
| Auth persistence | Sign in, reboot | Session restored (MockAuthProvider always authenticated; GoogleAuth persists via localStorage) |

### 13.3 Hardware adapter testing (requires implementation)

| Test | Method | Pass criteria |
|------|--------|--------------|
| Wi-Fi scan | Settings → Wi-Fi | Real SSIDs listed |
| Wi-Fi connect | Select network, enter password | Connected network shown, internet available |
| Bluetooth scan | Settings → Bluetooth | Real devices listed |
| Bluetooth connect | Pair and connect device | Device shows as connected |
| GPS fix | Open Maps with USB GPS module connected | GPS active in status bar, map centres on real location |
| Power state file | `cat /run/spark-power-state` | Shows `on` during operation |
| Brightness (DSI display only) | Settings → Brightness slider | Screen dims/brightens |


---

## 14. Phase 2 Implementation Prerequisites

Before any Pi adapter code is written, these must be true:

- [ ] Pi hardware is physically available and Pi OS Lite (Bookworm 64-bit) is installed
- [ ] `setup.sh` has been run successfully on the Pi at least once
- [ ] Cold boot timing has been measured (ADR-005 revisit trigger is >8 s)
- [ ] Touch input driver confirmed working
- [ ] NetworkManager confirmed as the Wi-Fi manager (`nmcli --version`)
- [ ] BlueZ confirmed installed (`bluetoothctl --version`)
- [ ] GPS hardware chosen and `gpsd` confirmed available (`gpsd --version`)
- [ ] `localStorage` durability confirmed across hard power cuts (critical for auth/settings)

---

## 15. Phase 2.0 Code Changes

| File | Change | Reason |
|------|--------|--------|
| `docs/adr/ADR-013-auth-storage-and-boot-readiness.md` | Status: Proposed → Accepted | Implementation complete in bootManager.ts and GoogleAuthProvider.ts |
| `src/components/navigation/SparkDock.tsx` | Derives dock items from `dockApps` instead of hardcoded `ITEMS` array; local `DOCK_ICONS` Record<AppId, …> keeps TypeScript exhaustiveness checking | Eliminates manual sync risk; TypeScript errors if AppId added without icon |

---

## 16. Phase 2.1 Code Changes

| File | Change | Reason |
|------|--------|--------|
| `src/platform/piAdapter.ts` | **New file.** `createPiPowerAdapter()` factory + `piPlatform` bundle. PowerAdapter polls `localhost:4174/spark/power-state` via `fetch()`. All other adapters delegate to `browserPlatform`. | Pi PowerAdapter implementation |
| `src/platform/index.ts` | Imports `piPlatform` from `piAdapter.ts`; `VITE_TARGET=pi` now selects it instead of `browserPlatform`. Removes the TODO comment. | Activates the Pi platform path |
| `src/core/bootManager.ts` | Imports `platform` and `eventBus`; adds Phase 6 that calls `platform.power.onShutdownSignal()` and emits `"power:state-changed"` on the event bus | First consumer of the PowerAdapter; decouples UI from platform layer |
| `pi/power-server.js` | **New file.** Zero-dependency Node.js HTTP server. Reads `/run/spark-power-state`, serves `GET /spark/power-state` on `127.0.0.1:4174`. Returns `"unavailable"` when file is absent or unreadable. | Bridge between Linux filesystem and Chromium renderer |
| `pi/systemd/spark-power-bridge.service` | **New file.** systemd unit running `power-server.js` as user `pi`, after `spark-ignition.service`. | Manages the bridge process lifecycle on Pi |
| `pi/setup.sh` | Copies and enables `spark-power-bridge.service` alongside the existing services. Updates the done message. | Deploy the new service on Pi |

---

## 17. Phase 2.2 Code Changes

| File | Change | Reason |
|------|--------|--------|
| `src/services/providers/LinuxWiFiAdapter.ts` | **New file.** Implements `WiFiAdapter` for Pi/Linux. Routes all operations to `pi/wifi-server.js` via `fetch()`. Injected fetch override for testability. | Pi Wi-Fi adapter implementation |
| `src/services/WiFiService.ts` | Constructor selects `LinuxWiFiAdapter` when `VITE_TARGET=pi`, `BrowserMockWiFiAdapter` otherwise. Vite tree-shakes the unused branch. | Wires adapter selection to build target |
| `pi/wifi-server.js` | **New file.** Node.js HTTP bridge on port 4175. Executes `nmcli` via `execFile` (no shell). Exposes 7 endpoints. Passwords accepted in POST body only, never logged. | Bridge between nmcli and Chromium renderer |
| `pi/systemd/spark-wifi-bridge.service` | **New file.** systemd unit running `wifi-server.js` as user `pi`, after `NetworkManager.service`. | Manages bridge lifecycle on Pi |
| `pi/setup.sh` | Copies and enables `spark-wifi-bridge.service`. Updates done message. | Deploy the new service on Pi |

---

## 18. Phase 2.3 Code Changes

| File | Change | Reason |
|------|--------|--------|
| `src/services/providers/LinuxBluetoothAdapter.ts` | **New file.** Implements `BluetoothAdapter` for Pi/Linux. Routes all 11 interface methods to `pi/bluetooth-server.js` via `fetch()`. MAC address validated before every POST. Injected fetch override for testability. | Pi Bluetooth adapter implementation |
| `src/services/BluetoothService.ts` | Constructor selects `LinuxBluetoothAdapter` when `VITE_TARGET=pi`, existing browser adapters otherwise. Sets `isWebBluetooth: false` on Pi. Vite tree-shakes the unused branch. | Wires adapter selection to build target |
| `pi/bluetooth-server.js` | **New file.** Node.js HTTP bridge on port 4176. Executes `bluetoothctl` via `execFile` (no shell). Manages scan child process. Exposes 11 endpoints. No PINs logged. | Bridge between bluetoothctl and Chromium renderer |
| `pi/systemd/spark-bluetooth-bridge.service` | **New file.** systemd unit running `bluetooth-server.js` as user `pi`, after `bluetooth.service`. | Manages bridge lifecycle on Pi |
| `pi/setup.sh` | Copies and enables `spark-bluetooth-bridge.service`. Updates done message. | Deploy the new service on Pi |

### Phase 2.3 Bluetooth Bridge Endpoints (`http://127.0.0.1:4176`)

| Method | Endpoint | bluetoothctl operation |
|--------|----------|----------------------|
| GET | `/spark/bt/state` | `bluetoothctl show` |
| GET | `/spark/bt/paired` | `bluetoothctl devices` + `bluetoothctl info <addr>` per device |
| GET | `/spark/bt/connected` | Same as paired, filtered to `Connected: yes` |
| GET | `/spark/bt/scan/results` | Returns in-memory scan cache (built by polling `bluetoothctl devices` during active scan) |
| POST | `/spark/bt/power` | `bluetoothctl power on\|off` |
| POST | `/spark/bt/scan/start` | `bluetoothctl scan on` (long-lived child process) |
| POST | `/spark/bt/scan/stop` | SIGTERM to scan process |
| POST | `/spark/bt/pair` | `bluetoothctl pair <addr>` |
| POST | `/spark/bt/unpair` | `bluetoothctl remove <addr>` |
| POST | `/spark/bt/connect` | `bluetoothctl connect <addr>` |
| POST | `/spark/bt/disconnect` | `bluetoothctl disconnect <addr>` |

### Phase 2.3 Bluetooth Capabilities — What is NOT implemented

The `BluetoothAdapter` interface covers device management (discovery, pair, connect). The following capabilities are **outside the current contract** and remain future work for SNR-350:

| Capability | Reason not in scope |
|------------|---------------------|
| A2DP audio routing (Bluetooth music to headset/speaker) | Requires PipeWire/PulseAudio profile configuration, separate from bluetoothctl |
| HFP/HSP phone calls | Separate audio profile management |
| AVRCP media control (play/pause from BT device) | MusicService integration not yet designed |
| Bluetooth OBEX (file transfer) | Not in `BluetoothAdapter` contract |
| Bluetooth tethering | Network concern, not `BluetoothAdapter` |
| Pairing PIN/passkey entry UI | BluetoothService has no PIN prompt flow yet; bluetoothctl's default-agent handles it at the system level |

### Phase 2.3 Bluetooth Verification

- Pi bundle: `http://127.0.0.1:4176/spark/bt` present ✓
- Browser bundle: `4176` absent ✓
- Browser bundle: mock BT device data (`JBL Clip`) present ✓ (browser adapters active)
- `npm run build`: exit 0 ✓
- `npm run lint`: exit 0 ✓

**NOT YET VALIDATED ON REAL PI HARDWARE.**  
Software dependency: `bluez` + `bluetoothctl` must be installed (`bluetoothctl --version`).  
On Pi OS Bookworm, BlueZ is usually pre-installed. Verify before deployment.

---

## 19. Phase 2.4 Code Changes

| File | Change | Reason |
|------|--------|--------|
| `src/platform/types.ts` | Added `timestamp: number` to `GpsCoordinates` | Enables staleness detection; sourced from gpsd TPV.time on Pi, `Date.now()` in browser |
| `src/platform/browserAdapter.ts` | Added `timestamp: Date.now()` to coords object in `watchPosition` callback | Satisfies updated interface; minimal change to browser GPS behaviour |
| `src/platform/piAdapter.ts` | Imports `LinuxGpsAdapter`; uses `import.meta.env` guard so it's only instantiated on Pi; removes browser GPS stub | Wires Pi GPS to platform bundle |
| `src/services/providers/LinuxGpsAdapter.ts` | **New file.** Implements `GpsAdapter` for Pi. Polls `localhost:4177/spark/gps/location` every 1 s. Validates response. Injected fetch override for testability. | Pi GPS adapter |
| `src/services/NavigationService.ts` | Added `GPS_STALE_MS = 3000` constant; `initGps()` now tracks `lastFixAt` from `coords.timestamp`; stale watchdog `setInterval` sets `gpsAvailable: false, gpsAccuracy: null` when last fix is older than `GPS_STALE_MS`. `currentCoords` preserved on stale. | Detects GPS signal loss on vehicle |
| `pi/gps-server.js` | **New file.** Persistent TCP connection to gpsd on port 2947. TPV parser with ISO timestamp validation and `epx`/`epy` accuracy derivation. Stale fix suppression (`STALE_MS = 3000`). HTTP on `127.0.0.1:4177`. | GPS bridge |
| `pi/systemd/spark-gps-bridge.service` | **New file.** systemd unit running `gps-server.js` as user `pi`, after `gpsd.service`. | Bridge lifecycle on Pi |
| `pi/setup.sh` | Installs `gpsd gpsd-clients`; copies and enables `spark-gps-bridge.service`; updates done message | GPS system dependency + bridge deployment |

### Phase 2.4 GPS Stale Detection — Two Layers

```
Physical GPS module
       ↓ NMEA/UBX ~1 Hz
gpsd (localhost:2947)
       ↓ TPV JSON stream
gps-server.js bridge
  ├── receivedAt = wall clock when TPV arrives
  ├── GET /spark/gps/location:
  │     if Date.now() - receivedAt > 3000 ms → { available: false }
  │     else → full fix with timestamp
       ↓ fetch() every 1 s
LinuxGpsAdapter
  └── if available=false → no callback, lastCoords unchanged
       ↓ onLocationChange callback with GpsCoordinates.timestamp
NavigationService.initGps()
  ├── lastFixAt = coords.timestamp on each callback
  └── setInterval every 3 s:
        if gpsAvailable && Date.now() - lastFixAt > 3000 ms:
            setState({ gpsAvailable: false, gpsAccuracy: null })
            currentCoords PRESERVED (last known position kept)
```

Layer 1 (bridge): never serves a position older than 3 s as "current".  
Layer 2 (NavigationService): if callbacks stop arriving, marks GPS unavailable within 3 s.  
Both layers are independent — either one alone is sufficient; both together are belt-and-braces.

### Phase 2.4 GPS — What is NOT implemented

| Capability | Status |
|------------|--------|
| GPS hardware selection / `/etc/default/gpsd` configuration | Hardware bring-up (Phase 2.6) |
| A-GPS (assisted GPS for faster cold start) | Future work |
| NMEA parsing inside SPARK | Intentionally in gpsd + bridge only |
| Multi-constellation GNSS (GPS + GLONASS + Galileo) | gpsd handles this transparently |
| GPS accuracy display in Maps UI | Not part of GPS adapter contract |
| Speed / heading display | Already in `NavigationState` (populated by Phase 2.4) |

**NOT YET VALIDATED ON REAL PI HARDWARE.**  
Software dependency: `gpsd` + `gpsd-clients` (`gpsd --version`).  
Hardware dependency: GPS module connected and configured in `/etc/default/gpsd`.

---

## 20. Phase 2.5 Code Changes

| File | Change | Reason |
|------|--------|--------|
| `src/services/providers/LinuxDisplayAdapter.ts` | **New file.** Implements `DisplayAdapter` for Pi. Polls `localhost:4178/spark/display/state` on construction to prime brightness cache. `setBrightness()` fire-and-forgets a POST. `getBrightness()` synchronous from cache. `wake()` documented no-op until Phase 2.6. Injected fetch override for testability. | Pi display adapter |
| `src/platform/piAdapter.ts` | Imports `LinuxDisplayAdapter`; instantiates it when `VITE_TARGET=pi` via `import.meta.env` guard in `piPlatform.display`. | Wires Pi display to platform bundle |
| `src/core/osStore.ts` | Imports `platform`; `setBrightness` action now calls `platform.display.setBrightness(clamped)` after updating Zustand state. | Connects UI brightness control to hardware |
| `pi/display-server.js` | **New file.** Discovers `/sys/class/backlight/` at startup (no hardcoded device name). Reads `max_brightness`. Exposes `GET /spark/display/state` and `POST /spark/display/brightness` on `127.0.0.1:4178`. Clamps values, validates input, handles EACCES. | Display bridge |
| `pi/systemd/spark-display-bridge.service` | **New file.** systemd unit running `display-server.js` as user `pi`. | Bridge lifecycle on Pi |
| `pi/setup.sh` | Copies and enables `spark-display-bridge.service`. Updates done message. | Deploy bridge on Pi |

### Phase 2.5 Display Architecture

```
osStore.setBrightness(level: 0–1)
  ├── set({ brightness: clamped })          ← Zustand state (UI reactivity)
  └── platform.display.setBrightness(level) ← hardware driver
              ↓
        LinuxDisplayAdapter (Pi) / no-op stub (browser)
              ↓  POST /spark/display/brightness { level }
        pi/display-server.js  (port 4178)
              ↓  clamp to [0, maxBrightness]
        writeFileSync(/sys/class/backlight/<device>/brightness, raw)
```

### Phase 2.5 Backlight Discovery

1. Bridge checks `/sys/class/backlight/` exists at startup.
2. Lists all entries; for each, reads `max_brightness` and validates it is a positive integer.
3. Reads `brightness` to confirm read access.
4. First entry that passes all checks is selected as the active device.
5. If no entry passes (missing directory, empty, unreadable, malformed), bridge returns `{available: false}` on all requests — no crash.
6. Device path is stored once at startup; no user-supplied path is ever used.

### Phase 2.5 Error and Fallback Behaviour

| Condition | Behaviour |
|-----------|-----------|
| `/sys/class/backlight/` absent | Bridge logs, returns `{available:false}`, SPARK continues at brightness=1 |
| No usable device in directory | Same as above |
| `max_brightness` unreadable / malformed | Device skipped during discovery |
| `brightness` unreadable (permission) | Device skipped during discovery |
| Write permission denied (EACCES) | `{ok:false, error:"Permission denied..."}` — no crash |
| Bridge unreachable | `LinuxDisplayAdapter` keeps cached value (1.0 default), no throw |
| Invalid `level` in POST body | `{ok:false, error:"level must be a finite number"}` |
| `level` out of range | Clamped to [0,1] before converting to raw — never writes out-of-range |

### Phase 2.5 — `wake()` status

`wake()` is a documented no-op in Phase 2.5. Implementing screen wake requires either:
- `xset dpms force on` (X11 — not applicable, SPARK uses Wayland/cage)
- `wlopm --on` or `wlr-randr` (Wayland) — requires knowing the display output name
- Writing to `/sys/class/backlight/*/bl_power` (backlight-specific, not universal)

The correct mechanism depends on the display hardware and compositor configuration, which are determined in Phase 2.6 hardware bring-up. The no-op is documented and safe.

### Phase 2.5 — What Requires Real Hardware

| Item | Status |
|------|--------|
| Backlight device present at `/sys/class/backlight/` | Requires DSI or I2C display with backlight driver |
| Write permission for `pi` user to brightness file | May require `pi` user in `video` group, or udev rule |
| `wake()` implementation | Requires Phase 2.6 display hardware selection |
| Brightness slider in Settings UI | Not yet added (no UI changes in Phase 2.5) |

**NOT YET VALIDATED ON REAL PI HARDWARE.**

---

## 21. Open Questions

| Question | Blocking? | Resolution path |
|----------|----------|----------------|
| What Raspberry Pi model will be used? | Yes — affects RAM, CPU, and USB port count | Hardware decision required |
| What display? | Yes — affects resolution, touch driver, brightness sysfs | Hardware decision required |
| What GPS module? | No — `gpsd` boundary confirmed regardless | Hardware decision required |
| Does the Pi OS Bookworm `cage` release support the required Wayland protocols? | No — tested path exists in setup.sh | Test at first Pi boot |
| Is A2DP audio output required before vehicle OBD integration? | Depends on UX priority | Product decision |
| Should `piAdapter.ts` grow per-adapter as phases complete, or split into separate files? | No | Recommend single `piAdapter.ts` until it exceeds ~300 lines, then split |
| Should `localStorage` be used on Pi or filesystem-backed storage later? | No — localStorage works | Decision: use localStorage for Phase 2; revisit if cage/Chromium shows persistence issues |
| WPE WebKit vs Chromium: should this be re-evaluated now? | ADR-005 says re-evaluate at >8 s boot | Measure at first Pi boot |
| `spark-power-bridge.service` runs as user `pi` — does that user have read access to `/run/spark-power-state`? | Must verify on Pi | `ignition_watch.py` writes the file; verify file permissions allow `pi` user to read `/run/` files |

