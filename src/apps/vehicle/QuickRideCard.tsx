import { SparkIcon } from "../../components/icons/SparkIcons";
import { SparkCard } from "../../components/cards/SparkCard";
import { useOsStore } from "../../core/osStore";

export function QuickRideCard() {
  const launchApp = useOsStore((s) => s.launchApp);

  return (
    <SparkCard>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <h3
            style={{
              fontSize:   14,
              fontWeight: 700,
              color:      "var(--spark-text-primary)",
              fontFamily: "var(--spark-font-display)",
            }}
          >
            Quick Ride
          </h3>
          <p style={{ marginTop: 3, fontSize: 12, color: "var(--spark-text-secondary)" }}>
            Resume last route or start navigation.
          </p>
        </div>
        <button
          onClick={() => launchApp("maps")}
          style={{
            display:        "flex",
            alignItems:     "center",
            justifyContent: "center",
            gap:            8,
            width:          "100%",
            borderRadius:   "var(--spark-r-md)",
            background:     "var(--spark-accent)",
            color:          "var(--spark-text-on-accent)",
            minHeight:      "var(--spark-touch-target)",
            fontWeight:     600,
            fontSize:       13,
            border:         "none",
            cursor:         "pointer",
            transition:     "transform 130ms var(--spark-ease), box-shadow 130ms var(--spark-ease)",
            boxShadow:      "var(--spark-shadow-accent)",
          }}
          onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.97)"; }}
          onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
        >
          <span>Open Maps</span>
          <SparkIcon.ArrowRight size={15} color="#fff" />
        </button>
      </div>
    </SparkCard>
  );
}
