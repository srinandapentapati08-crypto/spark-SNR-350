import { useSyncExternalStore } from "react";
import { vehicleService } from "../services/VehicleService";

export function useVehicle() {
  const state = useSyncExternalStore(
    (l) => vehicleService.subscribe(l),
    () => vehicleService.getState()
  );

  return {
    state,
    /** Dev/demo only — NOT called automatically */
    connectDemo: () => vehicleService.connectDemo(),
    disconnect: () => vehicleService.disconnect(),
  };
}
