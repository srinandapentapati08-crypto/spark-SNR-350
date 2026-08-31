import { SparkTile } from "../../components/cards/SparkCard";
import { SparkIcon } from "../../components/icons/SparkIcons";
import { useOsStore } from "../../core/osStore";

export function QuickActions() {
  const launchApp = useOsStore((s) => s.launchApp);

  return (
    <section>
      <h2 style={{
        fontSize: "var(--spark-text-2xs)", fontWeight: 600,
        textTransform: "uppercase", letterSpacing: "0.18em",
        color: "var(--spark-text-tertiary)", marginBottom: "var(--spark-space-3)",
      }}>
        Quick Access
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "var(--spark-space-3)" }}>
        <SparkTile label="Music"    icon={<SparkIcon.Music size={18} />}    onClick={() => launchApp("music")} />
        <SparkTile label="Maps"     icon={<SparkIcon.Maps size={18} />}     onClick={() => launchApp("maps")} />
        <SparkTile label="Settings" icon={<SparkIcon.Settings size={18} />} onClick={() => launchApp("settings")} />
      </div>
    </section>
  );
}
