/**
 * MapLibreProvider
 * ─────────────────────────────────────────────────────────────────
 * Implements MapsProvider using:
 *   - MapLibre GL JS       — open-source map renderer
 *   - OpenStreetMap tiles  — free, no key
 *   - Nominatim            — free OSM geocoding, no key
 *   - OSRM                 — free routing, no key (tries multiple endpoints)
 */

import * as maplibregl from "maplibre-gl";
import type { MapsProvider, LatLng, RouteResult, GeocodingResult } from "./MapsProvider";
import type { Destination } from "../NavigationService";

// ─── Map style (dark automotive) ─────────────────────────────────

const OSM_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: "raster" as const,
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a>",
      maxzoom: 19,
    },
  },
  layers: [{ id: "osm", type: "raster" as const, source: "osm" }],
};

// OSRM routing endpoints — tried in order until one succeeds
const OSRM_ENDPOINTS = [
  "https://router.project-osrm.org/route/v1/driving",
  "https://routing.openstreetmap.de/routed-car/route/v1/driving",
];

const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";

type MapStatus = "uninitialized" | "loading" | "ready" | "offline" | "error";

export class MapLibreProvider implements MapsProvider {
  readonly name = "MapLibre+OSM";

  private map: maplibregl.Map | null = null;
  private locationMarker: maplibregl.Marker | null = null;
  private destinationMarkers: maplibregl.Marker[] = [];
  private routeLayerAdded = false;
  private status: MapStatus = "uninitialized";

  getStatus(): MapStatus { return this.status; }

  async initialize(containerElement: HTMLElement): Promise<void> {
    // If already initialized (component remounted), destroy first
    if (this.map) this.destroy();

    this.status = "loading";

    try {
      this.map = new maplibregl.Map({
        container: containerElement,
        style: OSM_STYLE,
        center: [81.777, 17.005],  // Rajahmundry, AP
        zoom: 13,
        attributionControl: false,
        maxZoom: 18,
      });

      this.map.addControl(
        new maplibregl.AttributionControl({ compact: true }),
        "bottom-right"
      );

      await new Promise<void>((resolve, reject) => {
        if (!this.map) return reject(new Error("Map not created"));

        let resolved = false;
        const done = () => { if (!resolved) { resolved = true; resolve(); } };

        this.map.on("load", done);
        // "idle" fires after tiles render — catches cases where "load" fires late
        this.map.on("idle", done);
        // Tile errors are non-fatal — log but don't reject
        this.map.on("error", (e) => {
          console.warn("[MapLibre] Map error (non-fatal):", e);
        });

        // After 15s, check if canvas exists — if yes, the map is working
        // even if the "load" event didn't fire (common behind proxies/firewalls)
        setTimeout(() => {
          if (resolved) return;
          resolved = true;
          const canvas = containerElement.querySelector("canvas");
          if (canvas) {
            console.warn("[MapLibre] load event didn't fire but canvas exists — proceeding");
            resolve();
          } else {
            reject(new Error(
              "Map load timeout — tiles may be blocked. " +
              "Try: open tile.openstreetmap.org in a new tab to test connectivity."
            ));
          }
        }, 15000);
      });

      // Dark filter matching vehicle theme
      const canvas = containerElement.querySelector("canvas");
      if (canvas) {
        canvas.style.filter = "brightness(0.72) saturate(0.55) hue-rotate(195deg) contrast(1.05)";
        canvas.style.transition = "filter 0.3s ease";
      }

      this.status = "ready";
    } catch (err) {
      this.status = "error";
      throw err;
    }
  }

  showMap(center: LatLng, zoom = 14): void {
    this.map?.easeTo({ center: [center.lng, center.lat], zoom, duration: 600 });
  }

  showCurrentLocation(location: LatLng): void {
    if (!this.map) return;

    // Remove old location marker
    this.locationMarker?.remove();

    const el = document.createElement("div");
    el.style.cssText = [
      "width:18px;height:18px;border-radius:50%;",
      "background:#5b93ff;",
      "border:3px solid #fff;",
      "box-shadow:0 0 0 4px rgba(91,147,255,0.25),0 2px 8px rgba(0,0,0,0.4);",
    ].join("");

    this.locationMarker = new maplibregl.Marker({ element: el })
      .setLngLat([location.lng, location.lat])
      .addTo(this.map);
  }

  drawRoute(route: RouteResult): void {
    if (!this.map || route.polyline.length < 2) return;

    const coords = route.polyline.map((p) => [p.lng, p.lat] as [number, number]);

    const geojson = {
      type: "Feature" as const,
      properties: {},
      geometry: { type: "LineString" as const, coordinates: coords },
    };

    if (this.routeLayerAdded) {
      (this.map.getSource("spark-route") as maplibregl.GeoJSONSource)?.setData(geojson);
    } else {
      this.map.addSource("spark-route", { type: "geojson", data: geojson });

      // Shadow layer
      this.map.addLayer({
        id: "spark-route-shadow",
        type: "line",
        source: "spark-route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#000", "line-width": 8, "line-opacity": 0.25 },
      });

      // Route line
      this.map.addLayer({
        id: "spark-route-line",
        type: "line",
        source: "spark-route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#5b93ff",
          "line-width": 5,
          "line-opacity": 0.95,
        },
      });

      this.routeLayerAdded = true;
    }

    // Fit map to route
    const bounds = coords.reduce(
      (b, c) => b.extend(c as maplibregl.LngLatLike),
      new maplibregl.LngLatBounds(coords[0], coords[0])
    );
    this.map.fitBounds(bounds, { padding: { top: 80, bottom: 160, left: 40, right: 40 }, duration: 800 });
  }

  clearRoute(): void {
    if (!this.map) return;
    if (this.routeLayerAdded) {
      if (this.map.getLayer("spark-route-line"))   this.map.removeLayer("spark-route-line");
      if (this.map.getLayer("spark-route-shadow")) this.map.removeLayer("spark-route-shadow");
      if (this.map.getSource("spark-route"))       this.map.removeSource("spark-route");
      this.routeLayerAdded = false;
    }
    this.destinationMarkers.forEach((m) => m.remove());
    this.destinationMarkers = [];
  }

  addMarker(location: LatLng, label?: string): void {
    if (!this.map) return;

    const el = document.createElement("div");
    el.style.cssText = [
      "width:32px;height:40px;cursor:pointer;",
      "background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 40'%3E",
      "%3Cellipse cx='16' cy='38' rx='6' ry='2' fill='rgba(0,0,0,0.3)'/%3E",
      "%3Cpath d='M16 0C9.4 0 4 5.4 4 12c0 9 12 28 12 28S28 21 28 12C28 5.4 22.6 0 16 0z'",
      " fill='%235b93ff' stroke='%23fff' stroke-width='2'/%3E",
      "%3Ccircle cx='16' cy='12' r='5' fill='%23fff'/%3E%3C/svg%3E\");",
      "background-size:contain;background-repeat:no-repeat;",
    ].join("");

    const marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
      .setLngLat([location.lng, location.lat]);

    if (label) {
      marker.setPopup(
        new maplibregl.Popup({ offset: 40, closeButton: false })
          .setHTML(`<div style="font-size:13px;font-weight:600;padding:4px 8px;">${label}</div>`)
      );
    }

    marker.addTo(this.map);
    this.destinationMarkers.push(marker);
  }

  // ─── Search (Nominatim) ──────────────────────────────────────

  async search(query: string, nearLocation?: LatLng): Promise<GeocodingResult[]> {
    const url = new URL(`${NOMINATIM_BASE}/search`);
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", "10");
    url.searchParams.set("addressdetails", "1");

    if (nearLocation) {
      const d = 0.8;
      url.searchParams.set(
        "viewbox",
        `${nearLocation.lng - d},${nearLocation.lat + d},${nearLocation.lng + d},${nearLocation.lat - d}`
      );
      url.searchParams.set("bounded", "0");
    }

    const res = await fetch(url.toString(), {
      headers: { "Accept-Language": "en", "User-Agent": "SPARK-OS/0.3 (motorcycle dashboard)" },
    });

    if (!res.ok) throw new Error(`Nominatim search failed: ${res.status}`);

    const data = await res.json() as Array<{
      place_id: string;
      display_name: string;
      name: string;
      lat: string;
      lon: string;
      type: string;
      class: string;
    }>;

    return data.map((item) => ({
      name: item.name || item.display_name.split(",")[0],
      address: item.display_name,
      location: { lat: parseFloat(item.lat), lng: parseFloat(item.lon) },
      placeId: item.place_id,
    }));
  }

  // ─── Routing (OSRM — multiple endpoints for reliability) ────

  async route(origin: LatLng, destination: Destination): Promise<RouteResult> {
    const coords = `${origin.lng},${origin.lat};${destination.longitude},${destination.latitude}`;
    const params = "?overview=full&geometries=geojson&steps=true&annotations=false";

    let lastError: Error | null = null;

    for (const base of OSRM_ENDPOINTS) {
      try {
        const res = await fetch(`${base}/${coords}${params}`, {
          signal: AbortSignal.timeout(8000),
        });

        if (!res.ok) {
          lastError = new Error(`OSRM ${base} returned ${res.status}`);
          continue;
        }

        const data = await res.json() as {
          code: string;
          routes: Array<{
            distance: number;
            duration: number;
            geometry: { coordinates: [number, number][] };
            legs: Array<{
              steps: Array<{
                maneuver: {
                  instruction?: string;
                  type: string;
                  modifier?: string;
                };
                name: string;
                distance: number;
                duration: number;
                geometry: { coordinates: [number, number][] };
              }>;
            }>;
          }>;
        };

        if (data.code !== "Ok" || !data.routes?.length) {
          lastError = new Error("OSRM: no route found");
          continue;
        }

        const r = data.routes[0];
        const polyline: LatLng[] = r.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));

        const steps = (r.legs[0]?.steps ?? []).map((s) => {
          // Build human-readable instruction from maneuver
          const instruction = this.buildInstruction(s.maneuver.type, s.maneuver.modifier, s.name);
          return {
            instruction,
            distanceMetres: Math.round(s.distance),
            durationSeconds: Math.round(s.duration),
            startLocation: {
              lat: s.geometry.coordinates[0]?.[1] ?? origin.lat,
              lng: s.geometry.coordinates[0]?.[0] ?? origin.lng,
            },
            endLocation: {
              lat: s.geometry.coordinates[s.geometry.coordinates.length - 1]?.[1] ?? destination.latitude,
              lng: s.geometry.coordinates[s.geometry.coordinates.length - 1]?.[0] ?? destination.longitude,
            },
            maneuver: s.maneuver.type,
          };
        });

        return {
          distanceKm: Math.round(r.distance / 100) / 10,
          durationMinutes: Math.ceil(r.duration / 60),
          steps,
          polyline,
        };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        // Try next endpoint
      }
    }

    throw new Error(`Routing unavailable: ${lastError?.message ?? "all endpoints failed"}`);
  }

  private buildInstruction(type: string, modifier?: string, streetName?: string): string {
    const street = streetName && streetName !== "" ? ` onto ${streetName}` : "";
    switch (type) {
      case "depart":       return `Head ${modifier ?? "forward"}${street}`;
      case "arrive":       return "You have arrived at your destination";
      case "turn":         return `Turn ${modifier ?? ""}${street}`;
      case "new name":     return `Continue${street}`;
      case "merge":        return `Merge ${modifier ?? ""}${street}`;
      case "on ramp":      return `Take the ramp${street}`;
      case "off ramp":     return `Take the exit${street}`;
      case "fork":         return `Keep ${modifier ?? "straight"}${street}`;
      case "end of road":  return `Turn ${modifier ?? ""}${street}`;
      case "roundabout":   return `Enter roundabout${street}`;
      case "rotary":       return `Enter rotary${street}`;
      case "roundabout turn": return `At the roundabout turn ${modifier ?? ""}`;
      case "notification": return `Continue${street}`;
      case "use lane":     return `Use lane${street}`;
      default:             return `Continue${street || " straight"}`;
    }
  }

  async reverseGeocode(location: LatLng): Promise<string> {
    const url = new URL(`${NOMINATIM_BASE}/reverse`);
    url.searchParams.set("lat", location.lat.toString());
    url.searchParams.set("lon", location.lng.toString());
    url.searchParams.set("format", "json");
    url.searchParams.set("zoom", "16");

    const res = await fetch(url.toString(), {
      headers: { "Accept-Language": "en", "User-Agent": "SPARK-OS/0.3" },
    });
    const data = await res.json() as { display_name?: string; error?: string };
    if (data.error) throw new Error(data.error);
    return data.display_name ?? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`;
  }

  destroy(): void {
    this.locationMarker?.remove();
    this.locationMarker = null;
    this.clearRoute();
    this.map?.remove();
    this.map = null;
    this.routeLayerAdded = false;
    this.status = "uninitialized";
  }
}
