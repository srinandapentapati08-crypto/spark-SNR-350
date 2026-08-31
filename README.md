# SPARK OS — SNR-350

**System for Personalized Assistance, Reasoning & Knowledge**
*Navigation & Riding Edition — v0.3.0*

A premium motorcycle dashboard operating system built with React, TypeScript, and TailwindCSS.
Designed for the Raspberry Pi kiosk runtime. Developed in the browser.

---

## What is SPARK?

SPARK is a Personal Operating System. It revolves around one person, not a device.
The same intelligence adapts its context based on where it's running:

| Edition  | Context      | Platform                  |
|----------|--------------|---------------------------|
| SNR-350  | Riding       | Motorcycle dashboard (now)|
| SNP-M    | Personal     | Laptop / Mobile (future)  |
| SNF-85   | Fitness      | Watch / Mobile (future)   |

This repository builds **SNR-350 only**, but the architecture is designed for the full ecosystem.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy environment variables
cp .env.example .env
# Fill in your API keys (optional — app works without them, with graceful degradation)

# 3. Start dev server
npm run dev
```

**Required APIs (optional — degrades gracefully without them):**

| Feature        | Provider                     | Env var                        | Key needed? |
|----------------|------------------------------|--------------------------------|-------------|
| Google sign-in | Google OAuth 2.0 PKCE        | `VITE_GOOGLE_CLIENT_ID`        | Free (no billing) |
| Maps           | MapLibre GL JS + OpenStreetMap | —                            | **None** |
| Weather        | Open-Meteo                   | —                              | **None** |
| Music          | Demo library (MockMusicProvider) | —                          | **None** |
| Pi vs browser  | Platform adapter selector    | `VITE_TARGET`                  | N/A |

The app runs completely without any `.env` file. Google sign-in is the only optional enhancement.

---

## Architecture

```
src/
├── App.tsx                    # Root — boot phase → shell selection
├── core/
│   ├── osStore.ts             # Zustand: OS navigation, theme, boot, user
│   ├── eventBus.ts            # Typed broadcast bus (fire-and-forget only)
│   ├── serviceRegistry.ts     # Fault-isolated service boot tracking
│   ├── bootManager.ts         # Orchestrates service startup sequence
│   ├── AppRegistry.ts         # App id → component mapping
│   ├── AppManager.tsx         # Renders current app + lifecycle boundary
│   ├── LifecycleBoundary.tsx  # Per-app crash containment (error boundary)
│   └── BootScreen.tsx         # Animated boot → welcome → ready sequence
│
├── services/
│   ├── VehicleService.ts      # Telemetry — all null until OBD bridge
│   ├── BluetoothService.ts    # Backed by BluetoothAdapter interface
│   ├── WiFiService.ts         # Backed by WiFiAdapter interface
│   ├── MusicService.ts        # Backed by MusicProvider interface
│   ├── NavigationService.ts   # Backed by MapsProvider interface
│   ├── WeatherService.ts      # Backed by WeatherProvider interface
│   ├── settingsService.ts     # Persistent settings via platform storage
│   ├── notificationService.ts # Ride-aware notification management
│   └── providers/             # Concrete provider implementations
│       ├── GoogleMapsProvider.ts
│       ├── YouTubeMusicProvider.ts
│       ├── OpenWeatherMapProvider.ts
│       ├── BrowserMockBluetoothAdapter.ts
│       └── BrowserMockWiFiAdapter.ts
│
├── apps/
│   ├── home/                  # Ride-readiness dashboard
│   ├── music/                 # YouTube Music player
│   ├── maps/                  # Google Maps navigation
│   └── settings/              # Bluetooth · Wi-Fi · Display
│
├── components/
│   ├── cards/                 # SparkCard, SparkTile, MetricCard
│   ├── inputs/                # SearchBar
│   ├── buttons/               # SparkButton
│   └── navigation/            # SparkStatusBar, SparkDock
│
├── hooks/                     # useSyncExternalStore wrappers per service
├── platform/                  # HAL: storage, power, display, GPS, network
├── shells/vehicle/            # SNR-350 OS chrome (status bar + dock)
├── themes/tokens.css          # Design tokens — two themes: vehicle + indoor
└── types/spark.ts             # Shared types across all SPARK editions
```

### Key architectural rules

1. **Apps never import provider code.** `MapsApp` → `useNavigation` → `NavigationService` → `GoogleMapsProvider`. Not shorter.
2. **Services never import React.** The `subscribe/getState` pattern keeps services testable in isolation.
3. **Vehicle telemetry is always honest.** `null` means unknown. `N/A` is displayed, not invented values.
4. **Every service degrades offline.** No blank screens. No spinners that never resolve.
5. **One EventBus rule: broadcast only.** No request/response on the event bus. Use service calls.

---

## Design System

Two themes:

**`.theme-vehicle`** — Primary. Sunlight-legible, fully opaque, 60px touch targets (gloved hands).

**`.theme-indoor`** — Secondary. Floating glass, blur, translucency, 44px touch targets.

Toggle via Settings or the `[DAY / INDOOR]` button in the status bar (dev convenience).

All colors, spacing, and motion use CSS custom properties from `src/themes/tokens.css`.
**No hex values in components.**

---

## Raspberry Pi Setup

See `pi/setup.sh` for the full kiosk setup script.
The Plymouth boot splash in `pi/plymouth/spark/` handles the pre-Chromium boot animation.
The systemd services in `pi/systemd/` manage auto-start, ignition detection, and the Chromium kiosk process.

---

## ADR Index

| ADR | Decision |
|-----|----------|
| 001 | React + TypeScript + Vite for UI |
| 002 | Zustand for OS-level state only |
| 003 | Platform HAL layer (hardware abstraction) |
| 004 | Event bus for broadcasts only, not request/response |
| 005 | Chromium kiosk as prototype runtime |
| 006 | Fault containment — per-app crash isolation |
| 007 | Context Engine foundation (VoiceService interface) |
| 008 | useSyncExternalStore service pattern |
| 009 | Home screen = ride readiness, not app launcher |
| 010 | Provider pattern for external services |
| 011 | Vehicle telemetry honesty principle |
| 012 | Offline-first architecture |
