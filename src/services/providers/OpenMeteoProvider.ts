/**
 * OpenMeteoProvider
 * ─────────────────────────────────────────────────────────────────
 * Implements WeatherProvider using the Open-Meteo API.
 *
 * Completely FREE. No API key. No sign-up. No billing.
 * https://open-meteo.com/en/docs
 *
 * WMO weather interpretation codes → SPARK WeatherCondition:
 * https://open-meteo.com/en/docs#weathervariables
 */

import type { WeatherProvider, WeatherData } from "./WeatherProvider";
import type { WeatherCondition } from "../WeatherService";

const BASE = "https://api.open-meteo.com/v1";
const GEO_BASE = "https://geocoding-api.open-meteo.com/v1";

function wmoToCondition(code: number): WeatherCondition {
  if (code === 0)                    return "clear";
  if (code <= 2)                     return "partly-cloudy";
  if (code === 3)                    return "cloudy";
  if (code >= 45 && code <= 48)      return "fog";
  if (code >= 51 && code <= 67)      return "rain";
  if (code >= 71 && code <= 77)      return "cloudy";   // snow — unlikely in Rajahmundry
  if (code >= 80 && code <= 82)      return "rain";
  if (code >= 85 && code <= 86)      return "heavy-rain";
  if (code >= 95 && code <= 99)      return "thunderstorm";
  return "clear";
}

function wmoToLabel(code: number): string {
  if (code === 0)                    return "Clear Sky";
  if (code === 1)                    return "Mainly Clear";
  if (code === 2)                    return "Partly Cloudy";
  if (code === 3)                    return "Overcast";
  if (code >= 45 && code <= 48)      return "Foggy";
  if (code >= 51 && code <= 55)      return "Drizzle";
  if (code >= 61 && code <= 65)      return "Rain";
  if (code >= 66 && code <= 67)      return "Freezing Rain";
  if (code >= 71 && code <= 77)      return "Snow";
  if (code >= 80 && code <= 82)      return "Rain Showers";
  if (code >= 85 && code <= 86)      return "Snow Showers";
  if (code >= 95 && code <= 99)      return "Thunderstorm";
  return "Unknown";
}

interface OpenMeteoResponse {
  current: {
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    weather_code: number;
    surface_pressure: number;
    visibility: number;
  };
  daily: {
    sunrise: string[];
    sunset: string[];
  };
}

interface GeoResponse {
  results?: Array<{
    name: string;
    latitude: number;
    longitude: number;
    country: string;
  }>;
}

export class OpenMeteoProvider implements WeatherProvider {
  readonly name = "Open-Meteo";

  async fetchCurrent(lat: number, lon: number): Promise<WeatherData> {
    const url = new URL(`${BASE}/forecast`);
    url.searchParams.set("latitude", lat.toString());
    url.searchParams.set("longitude", lon.toString());
    url.searchParams.set("current", [
      "temperature_2m",
      "apparent_temperature",
      "relative_humidity_2m",
      "wind_speed_10m",
      "weather_code",
      "surface_pressure",
      "visibility",
    ].join(","));
    url.searchParams.set("daily", "sunrise,sunset");
    url.searchParams.set("timezone", "auto");
    url.searchParams.set("forecast_days", "1");
    url.searchParams.set("wind_speed_unit", "kmh");

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new Error(`Open-Meteo request failed: ${res.status}`);
    }

    const data = await res.json() as OpenMeteoResponse;
    const c = data.current;
    const code = c.weather_code;

    // Try reverse geocode for location name
    let location = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
    try {
      location = await this.reverseGeocode(lat, lon);
    } catch {
      // Non-critical — use coordinate fallback
    }

    return {
      location,
      temperature: Math.round(c.temperature_2m),
      feelsLike: Math.round(c.apparent_temperature),
      condition: wmoToCondition(code),
      conditionLabel: wmoToLabel(code),
      humidity: c.relative_humidity_2m,
      windSpeed: Math.round(c.wind_speed_10m),
      pressure: Math.round(c.surface_pressure),
      visibility: Math.round(c.visibility / 1000),  // m → km
      uvIndex: 0,  // Open-Meteo UV is hourly, skip for now
      sunrise: new Date(data.daily.sunrise[0]).getTime(),
      sunset:  new Date(data.daily.sunset[0]).getTime(),
      fetchedAt: Date.now(),
    };
  }

  async fetchByCity(city: string): Promise<WeatherData> {
    // Geocode city name to coords first
    const geoUrl = new URL(`${GEO_BASE}/search`);
    geoUrl.searchParams.set("name", city);
    geoUrl.searchParams.set("count", "1");
    geoUrl.searchParams.set("language", "en");
    geoUrl.searchParams.set("format", "json");

    const res = await fetch(geoUrl.toString());
    const data = await res.json() as GeoResponse;

    if (!data.results?.length) {
      throw new Error(`City "${city}" not found`);
    }

    const { latitude, longitude } = data.results[0];
    return this.fetchCurrent(latitude, longitude);
  }

  /** Nominatim reverse geocode for a human-readable location name */
  private async reverseGeocode(lat: number, lon: number): Promise<string> {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", lat.toString());
    url.searchParams.set("lon", lon.toString());
    url.searchParams.set("format", "json");
    url.searchParams.set("zoom", "10");  // city level

    const res = await fetch(url.toString(), {
      headers: { "Accept-Language": "en" },
    });
    const data = await res.json() as { address?: { city?: string; town?: string; village?: string; state?: string } };
    const a = data.address;
    return a?.city ?? a?.town ?? a?.village ?? a?.state ?? `${lat.toFixed(2)},${lon.toFixed(2)}`;
  }
}
