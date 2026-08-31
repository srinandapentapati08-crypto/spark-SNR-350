/**
 * SettingsApp — SPARK OS
 * Vehicle settings: calm, large, readable while riding.
 */

import { SettingsGroup } from "./SettingsGroup";
import { SettingsRow } from "./SettingsRow";
import { BluetoothSection } from "./BluetoothSection";
import { WiFiSection } from "./WiFiSection";
import { SparkIcon } from "../../components/icons/SparkIcons";
import { useOsStore } from "../../core/osStore";
import { settingsService } from "../../services/settingsService";

export function SettingsApp() {
  const theme    = useOsStore((s) => s.theme);
  const setTheme = useOsStore((s) => s.setTheme);

  const handleThemeToggle = async () => {
    const next = theme === "vehicle" ? "indoor" : "vehicle";
    setTheme(next);
    await settingsService.set("theme", next);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, paddingBottom: 16 }}>

      {/* Header */}
      <div style={{ paddingTop: 2 }}>
        <h1 style={{
          fontSize:      22,
          fontWeight:    700,
          color:         "var(--spark-text-primary)",
          fontFamily:    "var(--spark-font-display)",
          letterSpacing: "-0.01em",
          lineHeight:    1.1,
        }}>
          Settings
        </h1>
        <p style={{ marginTop: 3, fontSize: 11, color: "var(--spark-text-tertiary)", letterSpacing: "0.02em" }}>
          SNR-350 · Build 0.3.0
        </p>
      </div>

      <BluetoothSection />

      <WiFiSection />

      {/* Display */}
      <SettingsGroup title="Display">
        <SettingsRow
          icon={<SparkIcon.Monitor size={15} color="var(--spark-text-secondary)" />}
          label="Theme"
          description={
            theme === "vehicle"
              ? "Daylight — high contrast"
              : "Indoor — floating glass"
          }
          action={{
            label:   theme === "vehicle" ? "Indoor" : "Day",
            onClick: handleThemeToggle,
          }}
          first
          last
        />
      </SettingsGroup>

      {/* About */}
      <SettingsGroup title="About">
        <SettingsRow
          icon={<SparkIcon.Info size={15} color="var(--spark-text-secondary)" />}
          label="SPARK OS"
          description="SNR-350 Navigation & Riding"
          value="v0.3.0"
          first
        />
        <SettingsRow
          label="Edition"
          value="SNR-350"
          last
        />
      </SettingsGroup>

    </div>
  );
}
