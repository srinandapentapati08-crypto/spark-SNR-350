import { SparkCard } from "./SparkCard";

type MetricStatus = "normal" | "warning" | "critical" | "na";

interface MetricCardProps {
  label: string;
  /** Pass null to render "N/A" */
  value: string | null;
  unit?: string;
  status?: MetricStatus;
  icon?: React.ReactNode;
  compact?: boolean;
}

const STATUS_COLOR: Record<MetricStatus, string> = {
  normal:   "var(--spark-text-primary)",
  warning:  "var(--spark-warning)",
  critical: "var(--spark-danger)",
  na:       "var(--spark-text-tertiary)",
};

export function MetricCard({
  label,
  value,
  unit,
  status,
  icon,
  compact = false,
}: MetricCardProps) {
  const isNA = value === null;
  const resolvedStatus: MetricStatus = status ?? (isNA ? "na" : "normal");
  const displayValue = isNA ? "N/A" : value;

  return (
    <SparkCard
      raised
      noPadding
      style={{ padding: compact ? "var(--spark-space-3) var(--spark-space-4)" : "var(--spark-space-4) var(--spark-space-4)" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "var(--spark-space-2)", marginBottom: "var(--spark-space-2)", opacity: isNA ? 0.5 : 1 }}>
        {icon && (
          <span style={{ display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: "var(--spark-accent)", opacity: isNA ? 0.5 : 1, lineHeight: 1 }}>
            {icon}
          </span>
        )}
        <p style={{ fontSize: "var(--spark-text-2xs)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.14em", color: "var(--spark-text-tertiary)", lineHeight: 1 }}>
          {label}
        </p>
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: "var(--spark-space-1)" }}>
        <span style={{
          fontSize:   compact ? "clamp(15px, 2.4vw, 20px)" : "clamp(18px, 2.8vw, 24px)",
          fontWeight: 700, lineHeight: 1,
          color: STATUS_COLOR[resolvedStatus],
          fontFamily: "var(--spark-font-display)",
          fontVariantNumeric: "tabular-nums",
        }}>
          {displayValue}
        </span>
        {unit && !isNA && (
          <span style={{ fontSize: "var(--spark-text-xs)", fontWeight: 500, color: "var(--spark-text-tertiary)" }}>
            {unit}
          </span>
        )}
      </div>

      {(resolvedStatus === "warning" || resolvedStatus === "critical") && (
        <div style={{ marginTop: "var(--spark-space-2)", height: 2, width: 20, borderRadius: 2, background: STATUS_COLOR[resolvedStatus] }} />
      )}
    </SparkCard>
  );
}
