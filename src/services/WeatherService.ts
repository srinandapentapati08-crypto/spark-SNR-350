/**
 * WeatherService
 * ─────────────────────────────────────────────────────────────────
 * Manages weather state. Fetches from the active WeatherProvider
 * (OpenWeatherMap in production, Mock when offline/unconfigured).
 *
 * Offline-first: on fetch failure, the last successful reading is
 * preserved and shown with a "last updated" timestamp and an offline
 * indicator — the UI is never blank.
 *
 * Provider abstraction: apps/components never import weather APIs.
 * All external calls happen here.
 *
 * Pattern: useSyncExternalStore-compatible (subscribe + getState).
 */

import { eventBus } from "../core/eventBus";
import type { WeatherProvider } from "./providers/WeatherProvider";
import { OpenMeteoProvider } from "./providers/OpenMeteoProvider";

export type WeatherCondition =
  | "clear"
  | "partly-cloudy"
  | "cloudy"
  | "rain"
  | "heavy-rain"
  | "thunderstorm"
  | "fog"
  | "hot"
  | "windy";

export interface WeatherState {
  /** true while initial fetch is in progress */
  loading: boolean;
  /** true when last fetch failed and we're showing cached data */
  offline: boolean;
  location: string;
  temperature: number | null;
  feelsLike: number | null;
  condition: WeatherCondition;
  conditionLabel: string;
  humidity: number | null;
  windSpeed: number | null;
  pressure: number | null;
  visibility: number | null;
  uvIndex: number | null;
  sunrise: number | null;
  sunset: number | null;
  /** Ride-specific advice derived from conditions */
  rideAdvice: string;
  lastUpdated: number | null;
}

const INITIAL_STATE: WeatherState = {
  loading: true,
  offline: false,
  location: "—",
  temperature: null,
  feelsLike: null,
  condition: "clear",
  conditionLabel: "—",
  humidity: null,
  windSpeed: null,
  pressure: null,
  visibility: null,
  uvIndex: null,
  sunrise: null,
  sunset: null,
  rideAdvice: "",
  lastUpdated: null,
};

function deriveRideAdvice(condition: WeatherCondition, temp: number | null): string {
  if (condition === "thunderstorm") return "⚠ Thunderstorm — do not ride.";
  if (condition === "heavy-rain")   return "⚠ Heavy rain — reduce speed, increase gap.";
  if (condition === "rain")         return "Rain expected — waterproof gear recommended.";
  if (condition === "fog")          return "Low visibility — ride slow, use low beam.";
  if (temp !== null && temp > 40)   return "Extreme heat — stay hydrated, take breaks.";
  if (condition === "windy")        return "Strong crosswinds — grip firmly at highway speeds.";
  return "Good conditions for riding.";
}

type Listener = () => void;

class WeatherService {
  private listeners = new Set<Listener>();
  private state: WeatherState = { ...INITIAL_STATE };
  private provider: WeatherProvider;
  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.provider = new OpenMeteoProvider();
  }

  getState(): WeatherState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  private setState(patch: Partial<WeatherState>): void {
    this.state = { ...this.state, ...patch };
    this.notify();
  }

  async initialize(): Promise<void> {
    // Default to Rajahmundry coordinates. When GPS is available
    // (Build 0.4.0+), NavigationService will call updateLocation().
    await this.fetchWeather(17.005, 81.777);

    // Refresh every 15 minutes
    this.refreshTimer = setInterval(
      () => this.fetchWeather(17.005, 81.777),
      15 * 60 * 1000
    );
  }

  async updateLocation(latitude: number, longitude: number): Promise<void> {
    await this.fetchWeather(latitude, longitude);
  }

  private async fetchWeather(lat: number, lon: number): Promise<void> {
    try {
      const data = await this.provider.fetchCurrent(lat, lon);

      this.setState({
        loading: false,
        offline: false,
        location: data.location,
        temperature: data.temperature,
        feelsLike: data.feelsLike,
        condition: data.condition,
        conditionLabel: data.conditionLabel,
        humidity: data.humidity,
        windSpeed: data.windSpeed,
        pressure: data.pressure,
        visibility: data.visibility,
        uvIndex: data.uvIndex,
        sunrise: data.sunrise,
        sunset: data.sunset,
        rideAdvice: deriveRideAdvice(data.condition, data.temperature),
        lastUpdated: Date.now(),
      });

      eventBus.emit("weather:updated", {
        temperature: data.temperature,
        condition: data.conditionLabel,
        location: data.location,
      });
    } catch {
      // Offline or API error — preserve last known data, flag offline
      if (this.state.lastUpdated !== null) {
        // We have cached data — show it with offline indicator
        this.setState({ loading: false, offline: true });
      } else {
        // No cached data — show fallback
        this.setState({
          loading: false,
          offline: true,
          location: "Rajahmundry",
          temperature: null,
          feelsLike: null,
          condition: "clear",
          conditionLabel: "Unavailable",
          humidity: null,
          windSpeed: null,
          rideAdvice: "Weather data unavailable. Check connection.",
        });
      }
    }
  }

  destroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
  }
}

export const weatherService = new WeatherService();
