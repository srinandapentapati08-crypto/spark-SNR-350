/**
 * MapsProvider Interface
 * ─────────────────────────────────────────────────────────────────
 * The contract every maps/navigation backend must implement.
 * NavigationService depends only on this interface.
 *
 * Current providers:
 *   GoogleMapsProvider    — Google Maps JavaScript API
 *   OfflineMapsProvider   — future: pre-cached tile server
 *
 * Usage: NavigationService selects the provider at boot based on
 * API key availability and network connectivity.
 */

import type { Destination } from "../NavigationService";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteResult {
  distanceKm: number;
  durationMinutes: number;
  steps: RouteStep[];
  polyline: LatLng[];
}

export interface RouteStep {
  instruction: string;
  distanceMetres: number;
  durationSeconds: number;
  startLocation: LatLng;
  endLocation: LatLng;
  maneuver: string;
}

export interface GeocodingResult {
  name: string;
  address: string;
  location: LatLng;
  placeId: string;
}

export type MapsProviderStatus = "uninitialized" | "loading" | "ready" | "offline" | "error";

export interface MapsProvider {
  readonly name: string;

  /** Initialize provider — load scripts, authenticate, etc. */
  initialize(containerElement: HTMLElement): Promise<void>;

  getStatus(): MapsProviderStatus;

  /** Render the map centred on the given location */
  showMap(center: LatLng, zoom?: number): void;

  /** Pan and zoom to current user location */
  showCurrentLocation(location: LatLng): void;

  /** Draw a route on the map */
  drawRoute(route: RouteResult): void;

  /** Clear any drawn route */
  clearRoute(): void;

  /** Place a marker */
  addMarker(location: LatLng, label?: string): void;

  /** Search for places */
  search(query: string, nearLocation?: LatLng): Promise<GeocodingResult[]>;

  /** Route from origin to destination */
  route(origin: LatLng, destination: Destination): Promise<RouteResult>;

  /** Reverse geocode coordinates to an address */
  reverseGeocode(location: LatLng): Promise<string>;

  /** Clean up map resources */
  destroy(): void;
}
