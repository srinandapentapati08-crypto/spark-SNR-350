/**
 * NavigationService
 * ─────────────────────────────────────────────────────────────────
 * Manages navigation state via a swappable MapsProvider.
 *
 * Dependency chain:
 *   MapsApp
 *         ↓
 *   NavigationService (this file)
 *         ↓
 *   MapsProvider (interface)
 *         ↓
 *   MapLibreProvider      (MapLibre GL JS + OpenStreetMap, no key)
 *   OfflineMapsProvider   (future — pre-cached tiles)
 *
 * Offline behaviour: when the provider fails to initialize,
 * service marks gpsAvailable=false and renders the recent
 * destinations list. Recent destinations are persisted in
 * localStorage via platform.storage for offline access.
 *
 * Pattern: useSyncExternalStore-compatible (subscribe + getState).
 */

import { eventBus } from "../core/eventBus";
import { platform } from "../platform";
import { MapLibreProvider } from "./providers/MapLibreProvider";
import type { MapsProvider, RouteResult } from "./providers/MapsProvider";

/**
 * How long without a GPS fix before the service marks GPS unavailable.
 * Chosen to be slightly longer than the LinuxGpsAdapter poll interval
 * (1 s) + bridge freshness threshold (3 s), so a single missed poll
 * doesn't cause a false stale event, but a disconnected module is
 * detected within ~3 s.
 */
const GPS_STALE_MS = 3_000;

export interface Destination {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  lastVisited: string | null;
  visitCount: number;
}

export interface RouteStep {
  instruction: string;
  distanceMetres: number;
  durationSeconds: number;
  maneuver: string;
}

export interface NavigationState {
  /** Whether a maps provider is loaded and ready */
  mapReady: boolean;
  providerName: string | null;
  mapProviderOffline: boolean;
  gpsAvailable: boolean;
  gpsAccuracy: number | null;
  speed: number | null;       // km/h
  heading: number | null;     // degrees
  altitude: number | null;    // metres
  currentCoords: { lat: number; lng: number } | null;
  activeRoute: boolean;
  destination: Destination | null;
  currentRoute: RouteResult | null;
  remainingDistance: number | null;  // km
  remainingTime: number | null;      // minutes
  nextStep: RouteStep | null;
  recentDestinations: Destination[];
  /** Set when route calculation fails — shown in the UI */
  routeError: string | null;
}

type Listener = () => void;

const DEFAULT_RECENT: Destination[] = [
  {
    id: "dest-1",
    name: "Rajahmundry Railway Station",
    address: "Station Rd, Rajahmundry, Andhra Pradesh",
    latitude: 17.005,
    longitude: 81.7773,
    lastVisited: new Date(Date.now() - 86400000).toISOString(),
    visitCount: 8,
  },
  {
    id: "dest-2",
    name: "Godavari Bridge",
    address: "Godavari Bridge, Rajahmundry",
    latitude: 16.9891,
    longitude: 81.7785,
    lastVisited: new Date(Date.now() - 172800000).toISOString(),
    visitCount: 12,
  },
  {
    id: "dest-3",
    name: "PVVS Petrol Station",
    address: "NH 16, Rajahmundry",
    latitude: 17.0024,
    longitude: 81.7697,
    lastVisited: new Date(Date.now() - 604800000).toISOString(),
    visitCount: 4,
  },
];

class NavigationService {
  private listeners = new Set<Listener>();
  private provider: MapsProvider | null = null;

  private state: NavigationState = {
    mapReady: false,
    providerName: null,
    mapProviderOffline: false,
    gpsAvailable: false,
    gpsAccuracy: null,
    speed: null,
    heading: null,
    altitude: null,
    currentCoords: null,
    activeRoute: false,
    destination: null,
    currentRoute: null,
    remainingDistance: null,
    remainingTime: null,
    nextStep: null,
    recentDestinations: DEFAULT_RECENT,
    routeError: null,
  };

  getState(): NavigationState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  private setState(patch: Partial<NavigationState>): void {
    this.state = { ...this.state, ...patch };
    this.notify();
  }

  async initialize(): Promise<void> {
    // Load cached recent destinations (offline-first)
    const cached = await platform.storage.get<Destination[]>("recent-destinations");
    if (cached?.length) {
      this.setState({ recentDestinations: cached });
    }

    // GPS: route through platform GPS adapter (ADR-003).
    // Browser: navigator.geolocation. Pi: gpsd via LinuxGpsAdapter.
    this.initGps();

    // Maps provider: try Google Maps, degrade gracefully if unavailable
    try {
      this.provider = new MapLibreProvider();
      this.setState({ providerName: this.provider.name, mapProviderOffline: false });
    } catch {
      this.setState({ mapProviderOffline: true, providerName: null });
    }
  }

  /**
   * Called by MapsApp when its map container div mounts.
   * Initializes the provider with the real DOM element.
   */
  async initMap(containerEl: HTMLElement): Promise<void> {
    if (!this.provider) {
      // Provider wasn't set in initialize() — create it now
      this.provider = new MapLibreProvider();
      this.setState({ providerName: this.provider.name });
    }

    // Reset offline flag before attempting — allows retry
    this.setState({ mapProviderOffline: false });

    try {
      await this.provider.initialize(containerEl);
      this.setState({ mapReady: true, mapProviderOffline: false });

      const { currentCoords } = this.state;
      if (currentCoords) {
        this.provider.showCurrentLocation(currentCoords);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[NavigationService] Map failed to initialize:", message);
      this.setState({ mapReady: false, mapProviderOffline: true });
      throw err; // Re-throw so MapsApp can log it
    }
  }

  private initGps(): void {
    // Route through the platform GPS adapter (ADR-003).
    // On Pi this will use gpsd instead of the browser Geolocation API.

    // Track the timestamp of the most recent fix for stale detection.
    let lastFixAt: number | null = null;

    // Subscribe to location updates. The unsubscribe handle is intentionally
    // not stored: GPS is session-scoped and should run for the entire OS
    // session, matching the pattern used by bootManager's power subscription.
    platform.gps.onLocationChange((coords) => {
      lastFixAt = coords.timestamp;
      this.setState({
        gpsAvailable: true,
        gpsAccuracy:  coords.accuracy,
        speed:   coords.speed    !== null ? Math.round(coords.speed * 3.6) : null,
        heading: coords.heading,
        altitude: coords.altitude,
        currentCoords: { lat: coords.latitude, lng: coords.longitude },
      });
      if (this.state.mapReady && this.provider) {
        this.provider.showCurrentLocation({ lat: coords.latitude, lng: coords.longitude });
      }
    });

    // Initial availability — unknown until first fix arrives.
    if (!platform.gps.getCoordinates()) {
      this.setState({ gpsAvailable: false });
    }

    // Stale-fix watchdog: if GPS was active but stops reporting, mark it
    // unavailable. currentCoords is preserved so the map doesn't jump.
    // Runs every GPS_STALE_MS. Only fires when gpsAvailable is true and
    // the last fix is older than GPS_STALE_MS.
    setInterval(() => {
      if (!this.state.gpsAvailable) return;      // already unavailable
      if (lastFixAt === null) return;             // never had a fix
      if (Date.now() - lastFixAt > GPS_STALE_MS) {
        // Signal lost — mark unavailable but do NOT clear currentCoords.
        // The rider's last known position is still useful for display.
        this.setState({ gpsAvailable: false, gpsAccuracy: null });
      }
    }, GPS_STALE_MS);
  }

  getProvider(): MapsProvider | null {
    return this.provider;
  }

  async search(query: string): Promise<Destination[]> {
    if (!this.provider) return [];
    // Search works even before map is fully rendered (Nominatim doesn't need the map)
    const results = await this.provider.search(query, this.state.currentCoords ?? undefined);
    return results.map((r, i) => ({
      id: `search-${i}`,
      name: r.name,
      address: r.address,
      latitude: r.location.lat,
      longitude: r.location.lng,
      lastVisited: null,
      visitCount: 0,
    }));
  }

  async navigateTo(destination: Destination): Promise<void> {
    const origin = this.state.currentCoords ?? { lat: 17.005, lng: 81.777 };

    this.setState({
      activeRoute: true,
      destination,
      remainingDistance: null,
      remainingTime: null,
      nextStep: null,
      routeError: null,
    });

    eventBus.emit("navigation:route-started", { destination: destination.name });

    // Add destination marker regardless of routing success
    if (this.state.mapReady && this.provider) {
      this.provider.addMarker(
        { lat: destination.latitude, lng: destination.longitude },
        destination.name
      );
    }

    try {
      if (this.provider && this.state.mapReady) {
        const route = await this.provider.route(origin, destination);
        this.provider.drawRoute(route);
        const firstStep = route.steps[0];
        this.setState({
          currentRoute: route,
          remainingDistance: Math.round(route.distanceKm * 10) / 10,
          remainingTime: route.durationMinutes,
          routeError: null,
          nextStep: firstStep
            ? {
                instruction: firstStep.instruction,
                distanceMetres: firstStep.distanceMetres,
                durationSeconds: firstStep.durationSeconds,
                maneuver: firstStep.maneuver,
              }
            : null,
        });
      } else {
        // Map not ready yet — show destination info without drawn route
        this.setState({
          remainingDistance: null,
          remainingTime: null,
          nextStep: null,
          routeError: this.state.mapReady ? null : "Map still loading — route will appear when ready",
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Routing failed";
      console.warn("[NavigationService] Route failed:", message);
      // Keep activeRoute=true so the banner shows, but surface the error
      this.setState({
        routeError: message.includes("OSRM")
          ? "Routing service unavailable — showing destination only"
          : message,
      });
    }

    await this.recordVisit(destination);
  }

  cancelRoute(): void {
    this.provider?.clearRoute();
    this.setState({
      activeRoute: false,
      destination: null,
      currentRoute: null,
      remainingDistance: null,
      remainingTime: null,
      nextStep: null,
      routeError: null,
    });
    eventBus.emit("navigation:route-ended");
  }

  private async recordVisit(destination: Destination): Promise<void> {
    const updated: Destination = {
      ...destination,
      lastVisited: new Date().toISOString(),
      visitCount: destination.visitCount + 1,
    };

    const recent = [
      updated,
      ...this.state.recentDestinations.filter((d) => d.id !== destination.id),
    ].slice(0, 10); // Keep last 10

    this.setState({ recentDestinations: recent });

    // Persist for offline access
    await platform.storage.set("recent-destinations", recent);
  }
}

export const navigationService = new NavigationService();
