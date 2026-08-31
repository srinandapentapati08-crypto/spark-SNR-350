import { useSyncExternalStore } from "react";
import { weatherService } from "../services/WeatherService";

export function useWeather() {
  const state = useSyncExternalStore(
    (listener) => weatherService.subscribe(listener),
    () => weatherService.getState()
  );

  return { state };
}
