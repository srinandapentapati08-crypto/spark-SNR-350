import { SparkStatusBar } from "../../components/navigation/SparkStatusBar";
import { SparkDock }      from "../../components/navigation/SparkDock";
import { AppManager }     from "../../core/AppManager";
import { useOsStore }     from "../../core/osStore";

export function VehicleShell() {
  const theme = useOsStore((s) => s.theme);

  return (
    <div
      style={{
        position:  "relative",
        display:   "flex",
        flexDirection: "column",
        height:    "100%",
        width:     "100%",
        overflow:  "hidden",
        // Wallpaper — dark base in case image fails to load
        background: "#04070D",
      }}
    >
      {/* ── Wallpaper layer ──────────────────────────────────────── */}
      <div
        aria-hidden
        style={{
          pointerEvents: "none",
          position:      "absolute",
          inset:         0,
          backgroundImage:    "url('/wallpaper.jpg')",
          backgroundSize:     "cover",
          backgroundPosition: "center center",
          backgroundRepeat:   "no-repeat",
          // Dark overlay so UI stays readable on any wallpaper
          zIndex: 0,
        }}
      />
      {/* Overlay — dims the wallpaper to keep WCAG contrast */}
      <div
        aria-hidden
        style={{
          pointerEvents: "none",
          position:      "absolute",
          inset:         0,
          background:    theme === "vehicle"
            ? "rgba(4, 7, 13, 0.72)"   // vehicle: heavier dim for daylight legibility
            : "rgba(5, 7, 10, 0.62)",  // indoor: lighter so wallpaper breathes
          zIndex:        0,
        }}
      />

      {/* ── Shell chrome ─────────────────────────────────────────── */}
      <div style={{
        position:      "relative",
        zIndex:        1,
        display:       "flex",
        flexDirection: "column",
        height:        "100%",
      }}>
        <SparkStatusBar />
        <div style={{ flex: 1, overflow: "hidden" }}>
          <AppManager />
        </div>
        <SparkDock />
      </div>
    </div>
  );
}
