import { SettingsGroup } from "./SettingsGroup";
import { SettingsRow, SparkToggle } from "./SettingsRow";
import { SparkIcon } from "../../components/icons/SparkIcons";
import { useWifi } from "../../hooks/useWifi";
import type { WiFiNetwork } from "../../services/WiFiService";

function SignalBars({ signal }: { signal: number }) {
  const bars  = signal > 75 ? 4 : signal > 50 ? 3 : signal > 25 ? 2 : 1;
  const color = signal > 65 ? "var(--spark-success)" : signal > 35 ? "var(--spark-warning)" : "var(--spark-danger)";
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

function NetworkRow({ network, pending, onConnect }: {
  network:   WiFiNetwork;
  pending:   boolean;
  onConnect: () => void;
}) {
  return (
    <SettingsRow
      label={network.ssid}
      description={
        network.connected
          ? `Connected · ${network.frequency > 3000 ? "5 GHz" : "2.4 GHz"}`
          : `${network.security === "open" ? "Open" : network.security.toUpperCase()} · ${network.frequency > 3000 ? "5 GHz" : "2.4 GHz"}`
      }
      icon={
        pending ? (
          <div style={{
            width:        14,
            height:       14,
            borderRadius: "50%",
            border:       "2px solid var(--spark-border)",
            borderTopColor: "var(--spark-accent)",
            animation:    "spark-spin-cw 700ms linear infinite",
          }} />
        ) : network.security !== "open" && !network.connected ? (
          <SparkIcon.Lock size={13} color="var(--spark-text-tertiary)" />
        ) : (
          <SignalBars signal={network.signal} />
        )
      }
      action={pending ? undefined : {
        label:   network.connected ? "Disconnect" : "Connect",
        onClick: onConnect,
        variant: network.connected ? "destructive" : "normal",
      }}
    />
  );
}

export function WiFiSection() {
  const { state, setEnabled, scan, connect, disconnect } = useWifi();

  const networks = [...state.availableNetworks]
    // Merge connected state from connectedNetwork into each row
    .map((n) => ({ ...n, connected: state.connectedNetwork?.ssid === n.ssid }))
    .sort((a, b) => {
      if (a.connected && !b.connected) return -1;
      if (!a.connected && b.connected) return 1;
      return b.signal - a.signal;
    });

  const handleNetwork = (network: WiFiNetwork) => {
    if (network.connected) disconnect();
    else connect(network.ssid);
  };

  return (
    <SettingsGroup title="Wi-Fi">
      {/* Master toggle */}
      <div style={{
        display:      "flex",
        alignItems:   "center",
        gap:          14,
        padding:      "13px 18px",
        borderBottom: networks.length > 0 ? "1px solid var(--spark-border)" : "none",
        minHeight:    56,
      }}>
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
          {state.enabled
            ? <SparkIcon.WiFi size={15} color="var(--spark-accent)" />
            : <SparkIcon.WiFiOff size={15} color="var(--spark-text-tertiary)" />
          }
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 13, fontWeight: 500, color: "var(--spark-text-primary)" }}>
            Wi-Fi
          </p>
          <p style={{ marginTop: 2, fontSize: 11, color: "var(--spark-text-tertiary)" }}>
            {!state.enabled
              ? "Off"
              : state.adapterState === "scanning"
                ? "Scanning…"
                : state.connectedNetwork
                  ? state.connectedNetwork.ssid
                  : "Not connected"}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {state.enabled && (
            <button
              onClick={scan}
              disabled={state.adapterState === "scanning"}
              title="Scan for networks"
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
                cursor:         state.adapterState === "scanning" ? "not-allowed" : "pointer",
                opacity:        state.adapterState === "scanning" ? 0.5 : 1,
                transition:     "transform 130ms var(--spark-ease)",
              }}
              onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.9)"; }}
              onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
            >
              <SparkIcon.Refresh
                size={13}
                color="currentColor"
                style={{ animation: state.adapterState === "scanning" ? "spark-spin-cw 900ms linear infinite" : "none" }}
              />
            </button>
          )}
          <SparkToggle enabled={state.enabled} onToggle={() => setEnabled(!state.enabled)} />
        </div>
      </div>

      {/* Network list */}
      {state.enabled && networks.map((network) => (
        <NetworkRow
          key={network.bssid}
          network={network}
          pending={state.pendingSSID === network.ssid}
          onConnect={() => handleNetwork(network)}
        />
      ))}

      {state.enabled && networks.length === 0 && state.adapterState !== "scanning" && (
        <div style={{ padding: "10px 18px" }}>
          <p style={{ fontSize: 11, color: "var(--spark-text-tertiary)" }}>
            No networks found — tap scan to search
          </p>
        </div>
      )}

      {state.error && (
        <div style={{ padding: "8px 18px" }}>
          <p style={{ fontSize: 11, color: "var(--spark-danger)" }}>{state.error}</p>
        </div>
      )}
    </SettingsGroup>
  );
}
