/**
 * SparkButton
 * ─────────────────────────────────────────────────────────────────
 * System button with three visual variants and a destructive modifier.
 * All variants respect --spark-touch-target for gloved-hand sizing.
 */

import type { ButtonHTMLAttributes } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost";
  destructive?: boolean;
  size?: "sm" | "md" | "lg";
  /** Display a leading icon */
  iconLeft?: React.ReactNode;
  /** Display a trailing icon */
  iconRight?: React.ReactNode;
}

export function SparkButton({
  variant = "primary",
  destructive = false,
  size = "md",
  iconLeft,
  iconRight,
  className = "",
  children,
  ...rest
}: Props) {
  const sizeStyles = {
    sm: { px: "14px", fontSize: "13px", height: "36px" },
    md: { px: "20px", fontSize: "14px", height: "44px" },
    lg: { px: "28px", fontSize: "16px", height: "var(--spark-touch-target)" },
  }[size];

  const variantStyle: React.CSSProperties = (() => {
    if (destructive) {
      return {
        background:
          variant === "primary"
            ? "var(--spark-danger)"
            : "var(--spark-danger-bg)",
        color: variant === "primary" ? "#fff" : "var(--spark-danger)",
        border: variant !== "primary" ? "1px solid rgba(255,93,93,0.3)" : "none",
      };
    }
    switch (variant) {
      case "primary":
        return {
          background: "var(--spark-accent)",
          color: "#fff",
        };
      case "secondary":
        return {
          background: "var(--spark-surface-raised)",
          color: "var(--spark-text-primary)",
          border: "1px solid var(--spark-border)",
        };
      case "ghost":
        return {
          background: "transparent",
          color: "var(--spark-text-secondary)",
        };
    }
  })();

  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-[var(--spark-radius-md)] font-medium transition-all active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
      style={{
        height: sizeStyles.height,
        paddingLeft: sizeStyles.px,
        paddingRight: sizeStyles.px,
        fontSize: sizeStyles.fontSize,
        minWidth: "var(--spark-touch-target)",
        transitionDuration: "var(--spark-duration-fast)",
        transitionTimingFunction: "var(--spark-ease)",
        ...variantStyle,
      }}
      {...rest}
    >
      {iconLeft && <span className="flex-shrink-0">{iconLeft}</span>}
      {children && <span>{children}</span>}
      {iconRight && <span className="flex-shrink-0">{iconRight}</span>}
    </button>
  );
}
