import type { ReactNode } from "react";

export function SettingsGroup({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {title && (
        <h2
          style={{
            paddingLeft:   4,
            fontSize:      9.5,
            fontWeight:    600,
            textTransform: "uppercase",
            letterSpacing: "0.22em",
            color:         "var(--spark-text-tertiary)",
            lineHeight:    1,
          }}
        >
          {title}
        </h2>
      )}
      <div
        style={{
          overflow:          "hidden",
          borderRadius:      "var(--spark-r-md)",
          background:        "var(--spark-surface)",
          border:            "1px solid var(--spark-border)",
          backdropFilter:    "blur(var(--spark-blur))",
          WebkitBackdropFilter: "blur(var(--spark-blur))",
        }}
      >
        {children}
      </div>
    </div>
  );
}
