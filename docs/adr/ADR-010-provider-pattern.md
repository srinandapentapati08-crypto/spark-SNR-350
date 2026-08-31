# ADR-010: Provider Pattern for External Services

**Status:** Accepted — Build 0.3.0

## Problem

SPARK depends on external vendors: Google Maps, YouTube, OpenWeatherMap. Allowing apps or services
to import these APIs directly creates hard vendor lock-in. A future switch (e.g., Mapbox instead
of Google Maps, Spotify instead of YouTube) would require touching every app that uses navigation
or music.

## Decision

Every external dependency sits behind a Provider interface. Services depend on the interface,
not the concrete implementation. Providers are selected at service construction time.

```
App Layer         → never sees external APIs
   ↓
Service Layer     → depends on Provider interface only
   ↓
Provider Interface → typed contract, stable
   ↓
Concrete Provider → the actual API (Google, YouTube, OWM...)
```

Current providers:

| Interface          | Production             | Dev/Offline           |
|--------------------|------------------------|-----------------------|
| `MapsProvider`     | `GoogleMapsProvider`   | inline fallback grid  |
| `MusicProvider`    | `YouTubeMusicProvider` | offline banner        |
| `WeatherProvider`  | `OpenWeatherMapProvider`| `WeatherService` stub |
| `BluetoothAdapter` | `LinuxBluetoothAdapter`(future) | `BrowserMockBluetoothAdapter` |
| `WiFiAdapter`      | `LinuxWiFiAdapter` (future)     | `BrowserMockWiFiAdapter`      |

## Consequences

- Adding a new music provider (e.g. Spotify) means writing `SpotifyProvider implements MusicProvider`.
  Zero changes to `MusicService`, zero changes to `MusicApp`.
- Provider selection is a one-line change in the service constructor.
- API keys are environment variables (`VITE_*`) — never hardcoded.
- Offline mode is a first-class state in every service, not an afterthought.
