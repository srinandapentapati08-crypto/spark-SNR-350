/**
 * OpenWeatherMapProvider
 * ─────────────────────────────────────────────────────────────────
 * Implements WeatherProvider using the OpenWeatherMap Current
 * Weather API (v2.5 — free tier, no authentication changes needed).
 *
 * Requires: VITE_OPENWEATHER_API_KEY in .env
 *
 * API docs: https://openweathermap.org/current
 *
 * OWM condition codes → SPARK WeatherCondition mapping:
 *   2xx Thunderstorm → "thunderstorm"
 *   3xx Drizzle      → "rain"
 *   5xx Rain         → "rain" / "heavy-rain"
 *   6xx Snow         → "cloudy" (unlikely in Rajahmundry)
 *   7xx Atmosphere   → "fog"
 *   800 Clear        → "clear"
 *   80x Clouds       → "partly-cloudy" / "cloudy"
 */

import type { WeatherProvider, WeatherData } from "./WeatherProvider";
import type { WeatherCondition } from "../WeatherService";

const OWM_BASE = "https://api.openweathermap.org/data/2.5";

function mapOwmCondition(id: number): WeatherCondition {
  if (id >= 200 && id < 300) return "thunderstorm";
  if (id >= 300 && id < 400) return "rain";
  if (id >= 500 && id < 510) return "rain";
  if (id >= 510 && id < 600) return "heavy-rain";
  if (id >= 600 && id < 700) return "cloudy";
  if (id >= 700 && id < 800) return "fog";
  if (id === 800)             return "clear";
  if (id === 801 || id === 802) return "partly-cloudy";
  return "cloudy";
}

interface OWMResponse {
  name: string;
  dt: number;
  sys: { sunrise: number; sunset: number };
  main: {
    temp: number;
    feels_like: number;
    humidity: number;
    pressure: number;
  };
  wind: { speed: number };
  visibility: number;
  weather: Array<{ id: number; description: string }>;
  uvi?: number;
}

export class OpenWeatherMapProvider implements WeatherProvider {
  readonly name = "OpenWeatherMap";
  private readonly apiKey: string;

  constructor() {
    this.apiKey = import.meta.env.VITE_OPENWEATHER_API_KEY as string ?? "";
  }

  async fetchCurrent(lat: number, lon: number): Promise<WeatherData> {
    if (!this.apiKey) {
      throw new Error(
        "OpenWeatherMap API key not configured. Set VITE_OPENWEATHER_API_KEY in your .env file."
      );
    }

    const url = new URL(`${OWM_BASE}/weather`);
    url.searchParams.set("lat", lat.toString());
    url.searchParams.set("lon", lon.toString());
    url.searchParams.set("units", "metric");
    url.searchParams.set("appid", this.apiKey);

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new Error(`OpenWeatherMap request failed: ${res.status} ${res.statusText}`);
    }

    const data = await res.json() as OWMResponse;
    return this.mapResponse(data);
  }

  async fetchByCity(city: string): Promise<WeatherData> {
    if (!this.apiKey) {
      throw new Error(
        "OpenWeatherMap API key not configured. Set VITE_OPENWEATHER_API_KEY in your .env file."
      );
    }

    const url = new URL(`${OWM_BASE}/weather`);
    url.searchParams.set("q", city);
    url.searchParams.set("units", "metric");
    url.searchParams.set("appid", this.apiKey);

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new Error(`OpenWeatherMap request failed: ${res.status} ${res.statusText}`);
    }

    const data = await res.json() as OWMResponse;
    return this.mapResponse(data);
  }

  private mapResponse(data: OWMResponse): WeatherData {
    const weather = data.weather[0];
    const condition = mapOwmCondition(weather.id);

    // Condition label: capitalise OWM's description
    const conditionLabel =
      weather.description.charAt(0).toUpperCase() + weather.description.slice(1);

    // Wind speed: OWM gives m/s — convert to km/h
    const windSpeedKmh = Math.round(data.wind.speed * 3.6);

    // Visibility: OWM gives metres — convert to km
    const visibilityKm = Math.round(data.visibility / 100) / 10;

    return {
      location: data.name,
      temperature: Math.round(data.main.temp),
      feelsLike: Math.round(data.main.feels_like),
      condition,
      conditionLabel,
      humidity: data.main.humidity,
      windSpeed: windSpeedKmh,
      pressure: data.main.pressure,
      visibility: visibilityKm,
      uvIndex: data.uvi ?? 0,
      sunrise: data.sys.sunrise * 1000,
      sunset: data.sys.sunset * 1000,
      fetchedAt: Date.now(),
    };
  }
}
