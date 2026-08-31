import { SettingsGroup } from "./SettingsGroup";
import { SettingsRow, SparkToggle } from "./SettingsRow";
import { SparkIcon } from "../../components/icons/SparkIcons";
import { useBluetooth } from "../../hooks/useBluetooth";
import type { BtDevice } from "../../services/BluetoothService";

function SignalBars({ rssi }: { rssi: number | null }) {
  if (rssi === null) return null;
  const pct   = Math.min(100, Math.max(0, 100 + rssi));
  const bars  = pct > 65 ? 4 : pct > 35 ? 3 : pct > 15 ? 2 : 1;
  const color = pct > 65 ? "var(--spark-success)" : pct > 35 ? "var(--spark-warning)" : "var(--spark-danger)";
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 13 }}>
      {[1, 2, 3, 4].map((b) => (
        <div key={b} style={{
          width:        3,
          height:       `${b * 22}%`,
          borderRadius: 1.5,
          background:   b <= bars ? color : "var(--spark-border-strong)",
          transition:   "background 300ms var(--spark-ease)",
        }} />
      ))}
    </div>
  );
}

function DeviceRow({ device, pending, onAction }: {
  device:   BtDevice;
  pending:  boolean;
  onAction: () => void;
}) {
  const label       = device.connected ? "Disconnect" : device.paired ? "Connect" : "Pair";
  const destructive = device.connected;

  return (
    <SettingsRow
      label={device.name}
      description={
        device.connected ? `Connected · ${device.type}`
        : device.paired  ? `Paired · ${device.type}`
        :                  `${device.type} · Available`
      }
      icon={
        device.rssi !== null
          ? <SignalBars rssi={device.rssi} />
          : <SparkIcon.Bluetooth size={14} color="var(--spark-text-tertiary)" />
      }
      action={pending ? undefined : { label, onClick: onAction, variant: destructive ? "destructive" : "normal" }}
    >
      {pending && (
        <div style={{
          width:        16,
          height:       16,
          borderRadius: "50%",
          border:       "2px solid var(--spark-border)",
          borderTopColor: "var(--spark-accent)",
          animation:    "spark-spin-cw 700ms linear infinite",
          flexShrink:   0,
        }} />
      )}
    </SettingsRow>
  );
}

export function BluetoothSection() {
  const { state, setEnabled, startScan, stopScan, connect, disconnect } = useBluetooth();

  const allDevices: BtDevice[] = [
    ...state.availableDevices,
    ...state.pairedDevices.filter((p) => !state.availableDevices.some((a) => a.address === p.address)),
  // Merge connected state — pairedDevices objects may not have connected=true
  // even after a successful connect(), so we check connectedDevices separately.
  ].map((d) => ({
    ...d,
    connected: state.connectedDevices.some((c) => c.address === d.address),
  }));

  const handleAction = (device: BtDevice) => {
    if (device.connected) disconnect(device.address);
    else connect(device.address);
  };

  return (
    <SettingsGroup title="Bluetooth">
      {/* Master toggle row */}
      <div style={{
        display:      "flex",
        alignItems:   "center",
        gap:          14,
        padding:      "13px 18px",
        borderBottom: allDevices.length > 0 ? "1px solid var(--spark-border)" : "none",
        minHeight:    56,
      }}>
        {/* Icon badge */}
        <div style={{
          display:        "flex",
          alignItems:     "center",
          justifyContent: "center",
          flexShrink:     0,
          width:          34,
          height:         34,
          borderRadius:   "var(--spark-r-sm)",
          background:     state.enabled ? "var(--spark-accent-muted)" : "var(--spark-surface-raised)",
          border:         `1px solid ${state.enabled ? "rgba(91,147,255,0.25)" : "var(--spark-border)"}`,
          transition:     "background 220ms var(--spark-ease), border-color 220ms var(--spark-ease)",
        }}>
          <SparkIcon.Bluetooth
            size={15}
            color={state.enabled ? "var(--spark-accent)" : "var(--spark-text-tertiary)"}
          />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 13, fontWeight: 500, color: "var(--spark-text-primary)" }}>
            Bluetooth
          </p>
          <p style={{ marginTop: 2, fontSize: 11, color: "var(--spark-text-tertiary)" }}>
            {state.enabled
              ? state.scanning
                ? "Scanning…"
                : `${state.connectedDevices.length} connected`
              : "Off"}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {state.enabled && (
            <button
              onClick={state.scanning ? stopScan : startScan}
              title={state.scanning ? "Stop scan" : "Scan for devices"}
              style={{
                display:        "flex",
                alignItems:     "center",
                justifyContent: "center",
                width:          32,
                height:         32,
                borderRadius:   "50%",
                background:     "var(--spark-surface-raised)",
                border:         "1px solid var(--spark-border)",
                color:          "var(--spark-text-secondary)",
                cursor:         "pointer",
                transition:     "transform 130ms var(--spark-ease)",
              }}
              onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.9)"; }}
              onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
            >
              <SparkIcon.Refresh
                size={13}
                color="currentColor"
                style={{ animation: state.scanning ? "spark-spin-cw 900ms linear infinite" : "none" }}
              />
            </button>
          )}
          <SparkToggle enabled={state.enabled} onToggle={() => setEnabled(!state.enabled)} />
        </div>
      </div>

      {/* Device list */}
      {state.enabled && allDevices.map((device) => (
        <DeviceRow
          key={device.address}
          device={device}
          pending={state.pendingAddress === device.address}
          onAction={() => handleAction(device)}
        />
      ))}

      {/* Error */}
      {state.error && (
        <div style={{ padding: "8px 18px" }}>
          <p style={{ fontSize: 11, color: "var(--spark-danger)" }}>{state.error}</p>
        </div>
      )}

      {/* Web Bluetooth note */}
      {state.isWebBluetooth && state.enabled && (
        <div style={{ padding: "10px 18px", borderTop: "1px solid var(--spark-border)" }}>
          <p style={{ fontSize: 10, color: "var(--spark-text-tertiary)", lineHeight: 1.5 }}>
            Using Web Bluetooth API — BLE devices only. Full pairing requires the Raspberry Pi hardware.
          </p>
        </div>
      )}
    </SettingsGroup>
  );
}
