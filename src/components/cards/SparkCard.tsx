import type { HTMLAttributes } from "react";

// ─── SparkCard ───────────────────────────────────────────────────

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  raised?: boolean;
  noPadding?: boolean;
  /** Adds a subtle top accent border line */
  accent?: boolean;
  /** Hover highlight (for interactive cards) */
  interactive?: boolean;
}

export function SparkCard({
  className = "",
  style,
  children,
  raised = false,
  noPadding = false,
  accent = false,
  interactive = false,
  ...rest
}: CardProps) {
  return (
    <div
      className={[
        "rounded-[var(--spark-r-md)] border",
        noPadding ? "" : "p-[var(--spark-space-4)]",
        interactive ? "transition-all cursor-pointer hover:border-[var(--spark-border-strong)] active:scale-[0.99]" : "",
        className,
      ].join(" ")}
      style={{
        background: raised ? "var(--spark-surface-raised)" : "var(--spark-surface)",
        borderColor: "var(--spark-border)",
        backdropFilter: "blur(var(--spark-blur))",
        WebkitBackdropFilter: "blur(var(--spark-blur))",
        boxShadow: raised ? "var(--spark-shadow-sm)" : "none",
        ...(accent ? { borderTop: "2px solid var(--spark-accent)" } : {}),
        transitionDuration: "var(--spark-dur-fast)",
        transitionTimingFunction: "var(--spark-ease)",
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

// ─── SparkTile ───────────────────────────────────────────────────

interface TileProps extends HTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
}

export function SparkTile({
  label,
  icon,
  className = "",
  active = false,
  disabled = false,
  style,
  ...rest
}: TileProps) {
  return (
    <button
      disabled={disabled}
      className={[
        "flex flex-col items-center justify-center",
        "rounded-[var(--spark-r-md)] border",
        "transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed",
        className,
      ].join(" ")}
      style={{
        gap: "var(--spark-space-2)",
        padding: "var(--spark-space-3) var(--spark-space-2)",
        background: active ? "var(--spark-accent)" : "var(--spark-surface-raised)",
        borderColor: active ? "transparent" : "var(--spark-border)",
        minHeight: "clamp(56px, 9svh, 76px)",
        backdropFilter: "blur(var(--spark-blur))",
        WebkitBackdropFilter: "blur(var(--spark-blur))",
        transitionDuration: "var(--spark-dur-fast)",
        transitionTimingFunction: "var(--spark-ease)",
        boxShadow: active ? "var(--spark-shadow-accent)" : "var(--spark-shadow-sm)",
        ...style,
      }}
      {...rest}
    >
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: "clamp(26px, 4vw, 36px)", height: "clamp(26px, 4vw, 36px)",
        color: active ? "var(--spark-text-on-accent)" : "var(--spark-accent)",
      }}>
        {icon}
      </div>
      <span style={{
        fontSize: "var(--spark-text-xs)", fontWeight: 600, letterSpacing: "0.04em",
        lineHeight: 1, color: active ? "var(--spark-text-on-accent)" : "var(--spark-text-primary)",
        fontFamily: "var(--spark-font-body)",
      }}>
        {label}
      </span>
    </button>
  );
}
