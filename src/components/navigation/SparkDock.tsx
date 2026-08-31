import { useState } from "react";
import { useOsStore, type AppId } from "../../core/osStore";
import { dockApps } from "../../core/AppRegistry";
import { SparkIcon } from "../icons/SparkIcons";

/**
 * Icon map — the only dock-specific data not in AppRegistry.
 * AppRegistry deliberately doesn't carry UI icons to avoid importing
 * icon assets into a non-React module. This map is the sole place
 * where AppId → icon is declared.
 *
 * When a new app is added to AppRegistry with showInDock: true,
 * add its icon here. TypeScript will error if an AppId is missing.
 */
const DOCK_ICONS: Record<AppId, (props: { size?: number; color?: string }) => React.ReactElement> = {
  home:     SparkIcon.Home,
  music:    SparkIcon.Music,
  maps:     SparkIcon.Maps,
  vehicle:  SparkIcon.Motorcycle,
  settings: SparkIcon.Settings,
};

export function SparkDock() {
  const currentApp = useOsStore((s) => s.currentApp);
  const launchApp  = useOsStore((s) => s.launchApp);
  const goHome     = useOsStore((s) => s.goHome);
  const [pressed, setPressed] = useState<AppId | null>(null);

  return (
    <footer
      aria-label="Main navigation"
      style={{
        position: "relative", zIndex: 20,
        display: "flex", alignItems: "center", justifyContent: "center",
        height: "var(--spark-dock-h)",
        paddingBottom: "var(--spark-space-2)",
        flexShrink: 0, background: "transparent",
      }}
    >
      <nav
        style={{
          display: "flex", alignItems: "center",
          background: "rgba(10, 13, 18, 0.96)",
          border: "1px solid rgba(255,255,255,0.07)",
          borderRadius: "var(--spark-r-full)",
          backdropFilter: "blur(28px)",
          WebkitBackdropFilter: "blur(28px)",
          boxShadow: "0 -1px 0 rgba(255,255,255,0.04) inset, 0 2px 32px rgba(0,0,0,0.6), 0 8px 24px rgba(0,0,0,0.4)",
          padding: "var(--spark-space-1) var(--spark-space-2)",
          gap: 2,
        }}
      >
        {dockApps.map(({ id, title }) => {
          const Icon   = DOCK_ICONS[id];
          const active    = currentApp === id;
          const isPressed = pressed === id;

          return (
            <button
              key={id}
              onClick={() => id === "home" ? goHome() : launchApp(id)}
              onMouseDown={() => setPressed(id)}
              onMouseUp={() => setPressed(null)}
              onMouseLeave={() => setPressed(null)}
              onTouchStart={() => setPressed(id)}
              onTouchEnd={() => setPressed(null)}
              aria-label={title}
              aria-current={active ? "page" : undefined}
              style={{
                position: "relative",
                display: "flex", flexDirection: "column",
                alignItems: "center", justifyContent: "center",
                width: "var(--spark-dock-btn-w)",
                height: "var(--spark-dock-btn-h)",
                gap: "clamp(3px, 0.5svh, 5px)",
                borderRadius: "var(--spark-r-lg)",
                background: active
                  ? "linear-gradient(180deg, rgba(91,147,255,0.16) 0%, rgba(91,147,255,0.08) 100%)"
                  : "transparent",
                border: active ? "1px solid rgba(91,147,255,0.18)" : "1px solid transparent",
                transform: isPressed ? "scale(0.88)" : active ? "scale(1.03)" : "scale(1)",
                transition: "transform 180ms cubic-bezier(0.34,1.56,0.64,1), background 220ms var(--spark-ease), border-color 220ms var(--spark-ease)",
                cursor: "pointer",
                boxShadow: active ? "0 0 12px rgba(91,147,255,0.12)" : "none",
              }}
            >
              <div style={{
                transform: active ? "scale(1.08)" : "scale(1)",
                transition: "transform 250ms var(--spark-ease)",
                lineHeight: 1,
              }}>
                <Icon
                  size={20}
                  color={active ? "var(--spark-accent)" : "var(--spark-text-tertiary)"}
                />
              </div>

              <span style={{
                fontSize: "var(--spark-text-2xs)",
                fontWeight: active ? 700 : 500,
                letterSpacing: "0.05em",
                color: active ? "var(--spark-text-primary)" : "var(--spark-text-tertiary)",
                transition: "color 200ms var(--spark-ease)",
                textTransform: "uppercase",
                fontFamily: "var(--spark-font-body)",
                lineHeight: 1,
              }}>
                {title}
              </span>

              <span style={{
                position: "absolute",
                bottom: "clamp(3px, 0.5svh, 5px)",
                left: "50%", transform: "translateX(-50%)",
                width: active ? 20 : 0, height: 2.5,
                borderRadius: 2,
                background: "var(--spark-accent)",
                boxShadow: active ? "0 0 8px rgba(91,147,255,0.7)" : "none",
                opacity: active ? 1 : 0,
                transition: "width 250ms var(--spark-ease), opacity 250ms var(--spark-ease)",
              }} />
            </button>
          );
        })}
      </nav>
    </footer>
  );
}
