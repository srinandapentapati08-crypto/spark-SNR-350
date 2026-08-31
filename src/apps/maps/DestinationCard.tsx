import { SparkIcon } from "../../components/icons/SparkIcons";
import type { Destination } from "../../services/NavigationService";
import { useNavigation } from "../../hooks/useNavigation";

export function DestinationCard({
  destination,
  compact = false,
}: {
  destination: Destination;
  compact?: boolean;
}) {
  const { navigateTo } = useNavigation();

  if (compact) {
    return (
      <button
        onClick={() => navigateTo(destination)}
        className="flex w-full items-center gap-3 rounded-[var(--spark-r-md)] px-3 py-2.5 text-left transition-all active:scale-[0.98]"
        style={{
          background: "var(--spark-surface-raised)",
          border: "1px solid var(--spark-border)",
        }}
      >
        <SparkIcon.Pin size={14} color="var(--spark-accent)" />
        <div className="flex-1 min-w-0">
          <p className="truncate text-sm font-medium" style={{ color: "var(--spark-text-primary)" }}>
            {destination.name}
          </p>
          <p className="truncate text-[11px]" style={{ color: "var(--spark-text-tertiary)" }}>
            {destination.address}
          </p>
        </div>
      </button>
    );
  }

  return (
    <div
      className="rounded-[var(--spark-r-md)] p-3.5 space-y-3"
      style={{
        background: "var(--spark-surface)",
        border: "1px solid var(--spark-border)",
      }}
    >
      <div className="flex items-start gap-3">
        <div
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg"
          style={{
            background: "var(--spark-accent-muted)",
            border: "1px solid rgba(91,147,255,0.2)",
          }}
        >
          <SparkIcon.Pin size={16} color="var(--spark-accent)" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="truncate font-semibold text-sm" style={{ color: "var(--spark-text-primary)" }}>
            {destination.name}
          </p>
          <p className="truncate text-xs" style={{ color: "var(--spark-text-secondary)" }}>
            {destination.address}
          </p>
        </div>
      </div>
      <button
        onClick={() => navigateTo(destination)}
        className="flex w-full items-center justify-center gap-2 rounded-[var(--spark-r-md)] transition-all active:scale-[0.97]"
        style={{
          background: "var(--spark-accent)",
          color: "var(--spark-text-on-accent)",
          minHeight: "var(--spark-touch-target)",
          fontWeight: 600,
          fontSize: 13,
          border: "none",
          cursor: "pointer",
          boxShadow: "var(--spark-shadow-accent)",
        }}
      >
        <SparkIcon.Navigate size={15} color="#fff" />
        <span>Navigate</span>
      </button>
    </div>
  );
}
