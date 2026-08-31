import { useSyncExternalStore } from "react";
import { wifiService } from "../services/WiFiService";

export function useWifi() {
  const state = useSyncExternalStore(
    (l) => wifiService.subscribe(l),
    () => wifiService.getState()
  );

  return {
    state,
    setEnabled: (on: boolean) => wifiService.setEnabled(on),
    scan: () => wifiService.scan(),
    connect: (ssid: string, password?: string) => wifiService.connect(ssid, password),
    disconnect: () => wifiService.disconnect(),
    forget: (ssid: string) => wifiService.forget(ssid),
  };
}
