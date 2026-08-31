import { useSyncExternalStore } from "react";
import { bluetoothService } from "../services/BluetoothService";

export function useBluetooth() {
  const state = useSyncExternalStore(
    (l) => bluetoothService.subscribe(l),
    () => bluetoothService.getState()
  );

  return {
    state,
    setEnabled: (on: boolean) => bluetoothService.setEnabled(on),
    startScan: () => bluetoothService.startScan(),
    stopScan: () => bluetoothService.stopScanning(),
    connect: (address: string) => bluetoothService.connect(address),
    disconnect: (address: string) => bluetoothService.disconnect(address),
    forget: (address: string) => bluetoothService.forget(address),
  };
}
