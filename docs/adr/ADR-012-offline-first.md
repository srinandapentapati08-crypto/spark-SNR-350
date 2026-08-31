# ADR-012: Offline-First Architecture

**Status:** Accepted — Build 0.3.0

## Problem

SPARK runs on a motorcycle dashboard. Internet connectivity is intermittent — tunnels, rural roads,
mobile hotspot dropouts. Every service that depends on the network must degrade gracefully, not crash.

## Decision

Every network-dependent service follows this pattern:

### Weather
- `WeatherService` stores the last successful fetch in its in-memory state.
- On fetch failure, it sets `offline: true` and preserves the last known data.
- UI shows the last reading with a `lastUpdated` timestamp and a `WifiOff` icon.
- Never shows a blank or error state if any prior data exists.

### Navigation / Maps
- `NavigationService` caches `recentDestinations` in `platform.storage` (localStorage on browser,
  filesystem on Pi) on every successful navigation. Available offline.
- When `GoogleMapsProvider` fails to initialize (no key or no network), `mapProviderOffline` is
  set to `true` and the map area renders an honest "Map unavailable" state.
- Recent destinations remain fully usable for navigation intent even without a live map.

### Music
- `MusicService` sets `status: "offline"` when `YouTubeMusicProvider` fails.
- The Music app shows a clear offline banner explaining what's unavailable and why.
- Previously loaded track metadata is preserved in state for display.

### Bluetooth / Wi-Fi
- `BrowserMockBluetoothAdapter` and `BrowserMockWiFiAdapter` never throw on network errors
  (they have no network dependency). The real `LinuxBluetoothAdapter` / `LinuxWiFiAdapter`
  (Build 0.3.0+) must follow the same contract: failures degrade to a disconnected state,
  never crash the service.
- All adapter operations return Promises and failures are caught in the service layer.

## General Rule

```
Network failure → degrade to last known state + offline indicator
                  NEVER → crash, blank screen, or loading spinner that never resolves
```

## Consequences

- Every service state interface has explicit `offline: boolean` and `lastUpdated: number | null`.
- UI components must handle the offline state as a first-class visual.
- No service may throw an unhandled exception due to a network failure.
