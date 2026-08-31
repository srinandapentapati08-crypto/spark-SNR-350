/**
 * WeatherProvider Interface
 * ─────────────────────────────────────────────────────────────────
 * The contract every weather backend must implement.
 * WeatherService depends only on this interface.
 *
 * Current providers:
 *   OpenWeatherMapProvider — OpenWeatherMap Current Weather API
 *   MockWeatherProvider    — offline / dev fallback
 */

import type { WeatherCondition } from "../WeatherService";

export interface WeatherData {
  location: string;
  temperature: number;       // °C
  feelsLike: number;         // °C
  condition: WeatherCondition;
  conditionLabel: string;
  humidity: number;          // 0–100 %
  windSpeed: number;         // km/h
  pressure: number;          // hPa
  visibility: number;        // km
  uvIndex: number;
  sunrise: number;           // unix timestamp
  sunset: number;            // unix timestamp
  fetchedAt: number;         // unix timestamp ms
}

export interface WeatherProvider {
  readonly name: string;

  /** Fetch weather for coordinates. Throws on network failure. */
  fetchCurrent(lat: number, lon: number): Promise<WeatherData>;

  /** Fetch weather for a named location */
  fetchByCity(city: string): Promise<WeatherData>;
}
