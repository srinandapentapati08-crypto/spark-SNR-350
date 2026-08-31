import { SparkIcon } from "../../components/icons/SparkIcons";
import type { Destination } from "../../services/NavigationService";

function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.now() - new Date(iso).getTime();
  const days = Math.floor(ms / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

interface Props {
  destinations: Destination[];
  onNavigate: (dest: Destination) => void;
}

export function RecentDestinations({ destinations, onNavigate }: Props) {
  if (destinations.length === 0) return null;

  return (
    <div style={{ padding: "8px 12px" }}>
      <h2 style={{
        marginBottom:  6,
        fontSize:      9.5,
        fontWeight:    600,
        textTransform: "uppercase",
        letterSpacing: "0.18em",
        color:         "var(--spark-text-tertiary)",
      }}>
        Recent
      </h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {destinations.map((dest) => (
          <button
            key={dest.id}
            onClick={() => onNavigate(dest)}
            style={{
              display:      "flex",
              alignItems:   "center",
              gap:          10,
              width:        "100%",
              padding:      "7px 8px",
              borderRadius: "var(--spark-r-sm)",
              background:   "transparent",
              border:       "1px solid transparent",
              textAlign:    "left",
              cursor:       "pointer",
              transition:   "background 130ms var(--spark-ease), border-color 130ms var(--spark-ease)",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = "var(--spark-surface-raised)";
              (e.currentTarget as HTMLElement).style.borderColor = "var(--spark-border)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = "transparent";
              (e.currentTarget as HTMLElement).style.borderColor = "transparent";
            }}
          >
            <div style={{
              display:        "flex",
              alignItems:     "center",
              justifyContent: "center",
              flexShrink:     0,
              width:          28,
              height:         28,
              borderRadius:   "var(--spark-r-xs)",
              background:     "var(--spark-surface-raised)",
              border:         "1px solid var(--spark-border)",
            }}>
              <SparkIcon.Pin size={12} color="var(--spark-accent)" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 12, fontWeight: 500, color: "var(--spark-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                {dest.name}
              </p>
              <p style={{ fontSize: 10, color: "var(--spark-text-tertiary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                {dest.address}
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
              <SparkIcon.Clock size={9} color="var(--spark-text-tertiary)" />
              <span style={{ fontSize: 9.5, color: "var(--spark-text-tertiary)" }}>
                {timeAgo(dest.lastVisited)}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

