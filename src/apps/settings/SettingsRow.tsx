import type { ReactNode } from "react";

// ─── SparkToggle ─────────────────────────────────────────────────
// Larger than a web toggle — 56×30px for gloved fingers.

export function SparkToggle({
  enabled,
  onToggle,
  disabled = false,
}: {
  enabled: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      role="switch"
      aria-checked={enabled}
      disabled={disabled}
      onClick={onToggle}
      style={{
        position:    "relative",
        flexShrink:  0,
        width:       52,
        height:      28,
        borderRadius: "var(--spark-r-full)",
        background:  enabled
          ? "linear-gradient(90deg, var(--spark-accent) 0%, var(--spark-blue-pale) 100%)"
          : "var(--spark-surface-overlay)",
        border:      `1px solid ${enabled ? "transparent" : "var(--spark-border)"}`,
        cursor:      disabled ? "not-allowed" : "pointer",
        opacity:     disabled ? 0.4 : 1,
        transition:  "background 220ms var(--spark-ease), box-shadow 220ms var(--spark-ease)",
        boxShadow:   enabled ? "0 0 14px rgba(91,147,255,0.30)" : "none",
      }}
    >
      <span
        style={{
          position:     "absolute",
          top:          3,
          left:         enabled ? 27 : 3,
          width:        20,
          height:       20,
          borderRadius: "50%",
          background:   "#fff",
          boxShadow:    "0 1px 4px rgba(0,0,0,0.35)",
          transition:   "left 200ms var(--spark-ease)",
        }}
      />
    </button>
  );
}

// ─── SettingsRow ─────────────────────────────────────────────────
// Automotive sizing — taller rows, larger touch targets, clear hierarchy.

interface SettingsRowProps {
  icon?: ReactNode;
  label: string;
  description?: string;
  toggle?: { enabled: boolean; onToggle: () => void; disabled?: boolean };
  value?: string;
  action?: { label: string; onClick: () => void; variant?: "normal" | "destructive" };
  onPress?: () => void;
  first?: boolean;
  last?: boolean;
  children?: ReactNode;
}

export function SettingsRow({
  icon,
  label,
  description,
  toggle,
  value,
  action,
  onPress,
  first = false,
  children,
}: SettingsRowProps) {
  const Tag = onPress ? "button" : "div";

  return (
    <Tag
      {...(onPress ? { onClick: onPress } : {})}
      style={{ display: "block", width: onPress ? "100%" : undefined, textAlign: onPress ? "left" : undefined }}
    >
      <div
        style={{
          display: "flex", alignItems: "center",
          gap: "var(--spark-space-4)",
          padding: "var(--spark-space-4) var(--spark-space-5)",
          borderTop: !first ? "1px solid var(--spark-border)" : "none",
          minHeight: "clamp(48px, 8svh, 64px)",
          transition: onPress ? "background 130ms var(--spark-ease)" : undefined,
        }}
        onMouseEnter={(e) => {
          if (onPress) (e.currentTarget as HTMLElement).style.background = "var(--spark-surface-raised)";
        }}
        onMouseLeave={(e) => {
          if (onPress) (e.currentTarget as HTMLElement).style.background = "transparent";
        }}
      >
        {/* Icon container */}
        {icon && (
          <div
            style={{
              display:        "flex",
              alignItems:     "center",
              justifyContent: "center",
              flexShrink:     0,
              width:          34,
              height:         34,
              borderRadius:   "var(--spark-r-sm)",
              background:     "var(--spark-surface-raised)",
              border:         "1px solid var(--spark-border)",
              color:          "var(--spark-text-secondary)",
            }}
          >
            {icon}
          </div>
        )}

        {/* Label + description */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{
            fontSize:   "var(--spark-text-base)",
            fontWeight: 500, lineHeight: 1.3,
            color: "var(--spark-text-primary)",
          }}>
            {label}
          </p>
          {description && (
            <p style={{
              marginTop: "var(--spark-space-1)",
              fontSize: "var(--spark-text-sm)",
              color: "var(--spark-text-tertiary)",
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3,
            }}>
              {description}
            </p>
          )}
        </div>

        {/* Right-side controls */}
        {children}

        {toggle && (
          <SparkToggle
            enabled={toggle.enabled}
            onToggle={toggle.onToggle}
            disabled={toggle.disabled}
          />
        )}

        {value && !toggle && (
          <span style={{
            flexShrink:    0,
            fontSize:      12,
            fontWeight:    500,
            color:         "var(--spark-text-secondary)",
            letterSpacing: "0.02em",
          }}>
            {value}
          </span>
        )}

        {action && (
          <button
            onClick={(e) => { e.stopPropagation(); action.onClick(); }}
            style={{
              flexShrink:   0,
              padding:      "5px 14px",
              borderRadius: "var(--spark-r-full)",
              fontSize:     11,
              fontWeight:   600,
              cursor:       "pointer",
              letterSpacing: "0.03em",
              transition:   "background 130ms var(--spark-ease), transform 130ms var(--spark-ease)",
              background:   action.variant === "destructive"
                ? "var(--spark-danger-bg)"
                : "var(--spark-accent-muted)",
              color:        action.variant === "destructive"
                ? "var(--spark-danger)"
                : "var(--spark-accent)",
              border:       `1px solid ${action.variant === "destructive"
                ? "rgba(255,77,77,0.25)"
                : "rgba(91,147,255,0.25)"}`,
            }}
            onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.95)"; }}
            onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
          >
            {action.label}
          </button>
        )}
      </div>
    </Tag>
  );
}
