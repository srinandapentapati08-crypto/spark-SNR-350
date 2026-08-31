import { SparkCard } from "../../components/cards/SparkCard";
import { SparkIcon } from "../../components/icons/SparkIcons";
import { useWeather } from "../../hooks/useWeather";
import type { WeatherCondition } from "../../services/WeatherService";

// ─── Animated weather graphic ─────────────────────────────────────

function WeatherGraphic({ condition }: { condition: WeatherCondition }) {
  const accent = "var(--spark-accent)";
  const cyan   = "var(--spark-accent-2)";

  switch (condition) {
    case "clear":
      return (
        <svg width={44} height={44} viewBox="0 0 36 36" fill="none" aria-hidden>
          <circle cx="18" cy="18" r="14" stroke={accent} strokeOpacity={0.15} strokeWidth={1.5}
            style={{ animation: "spark-weather-glow 3s ease-in-out infinite" }} />
          <circle cx="18" cy="18" r="7" fill={accent} opacity={0.9}
            style={{ animation: "spark-weather-pulse 3s ease-in-out infinite" }} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line key={i}
                x1={18 + 10 * Math.cos(rad)} y1={18 + 10 * Math.sin(rad)}
                x2={18 + 14 * Math.cos(rad)} y2={18 + 14 * Math.sin(rad)}
                stroke={accent} strokeWidth={1.8} strokeLinecap="round"
                style={{ animation: `spark-weather-pulse 3s ease-in-out ${i * 0.15}s infinite` }}
              />
            );
          })}
        </svg>
      );
    case "partly-cloudy":
      return (
        <svg width={44} height={44} viewBox="0 0 36 36" fill="none" aria-hidden>
          <circle cx="14" cy="14" r="5" fill={accent} opacity={0.8}
            style={{ animation: "spark-weather-pulse 4s ease-in-out infinite" }} />
          <path d="M10 26c0-4 3-7 8-7h6a4 4 0 0 1 0 8H10z"
            fill="none" stroke={cyan} strokeWidth={1.8} strokeLinecap="round"
            style={{ animation: "spark-weather-drift 6s ease-in-out infinite" }} />
        </svg>
      );
    case "cloudy":
      return (
        <svg width={44} height={44} viewBox="0 0 36 36" fill="none" aria-hidden>
          <path d="M7 22c0-4.5 3.5-8 8-8h3a6 6 0 0 1 6 6v0a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4z"
            fill="none" stroke={cyan} strokeWidth={1.8} strokeLinecap="round"
            style={{ animation: "spark-weather-drift 7s ease-in-out infinite" }} />
          <path d="M22 20c0-3 2-5.5 5-5.5v0a4 4 0 0 1 0 8h-3"
            fill="none" stroke={accent} strokeWidth={1.5} strokeLinecap="round"
            style={{ animation: "spark-weather-drift 9s ease-in-out -2s infinite" }} />
        </svg>
      );
    case "rain":
    case "heavy-rain":
      return (
        <svg width={44} height={44} viewBox="0 0 36 36" fill="none" aria-hidden>
          <path d="M8 18c0-4 3-7 7-7h5a5 5 0 0 1 0 10H13a5 5 0 0 1-5-3z"
            fill="none" stroke={cyan} strokeWidth={1.8} strokeLinecap="round" />
          {[10, 16, 22].map((x, i) => (
            <line key={i} x1={x} y1={24} x2={x - 2} y2={30}
              stroke={accent} strokeWidth={1.8} strokeLinecap="round"
              style={{ animation: `spark-weather-rain 1.2s ease-in ${i * 0.3}s infinite` }} />
          ))}
        </svg>
      );
    case "thunderstorm":
      return (
        <svg width={44} height={44} viewBox="0 0 36 36" fill="none" aria-hidden>
          <path d="M8 16c0-4 3-6 7-6h5a5 5 0 0 1 0 10H13a5 5 0 0 1-5-4z"
            fill="none" stroke={cyan} strokeWidth={1.8} strokeLinecap="round" />
          <polyline points="20,22 16,28 19,28 15,34"
            fill="none" stroke="#FFB020" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
            style={{ animation: "spark-weather-pulse 2s ease-in-out infinite" }} />
        </svg>
      );
    case "windy":
      return (
        <svg width={44} height={44} viewBox="0 0 36 36" fill="none" aria-hidden>
          {[0, 1, 2].map((i) => (
            <path key={i}
              d={i === 0 ? "M6 10 h16 a3 3 0 1 0 0-4" : i === 1 ? "M6 16 h20 a3 3 0 1 0 0-4" : "M6 22 h12 a3 3 0 1 0 0-4"}
              fill="none" stroke={accent} strokeWidth={1.8} strokeLinecap="round"
              style={{ animation: `spark-weather-drift ${5 + i}s ease-in-out ${i * 0.4}s infinite` }} />
          ))}
        </svg>
      );
    default:
      return <SparkIcon.Sun size={44} color={accent} />;
  }
}

// ─── WeatherCard ──────────────────────────────────────────────────

export function WeatherCard() {
  const { state } = useWeather();

  if (state.loading) {
    return (
      <SparkCard style={{ minHeight: "clamp(120px, 18svh, 160px)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{
          width: 20, height: 20, borderRadius: "50%",
          border: "2px solid var(--spark-border)",
          borderTopColor: "var(--spark-accent)",
          animation: "spark-spin-cw 700ms linear infinite",
        }} />
      </SparkCard>
    );
  }

  return (
    <SparkCard
      style={{
        minHeight:     "clamp(120px, 18svh, 160px)",
        display:       "flex",
        flexDirection: "column",
        alignItems:    "center",
        position:      "relative",
        overflow:      "hidden",
        padding:       "var(--spark-space-4) var(--spark-space-3)",
      }}
    >
      {/* Title row */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        gap: "var(--spark-space-2)", width: "100%",
        marginBottom: "var(--spark-space-3)",
      }}>
        <p style={{
          fontSize: "var(--spark-text-2xs)", fontWeight: 700,
          textTransform: "uppercase", letterSpacing: "0.22em",
          color: "var(--spark-text-tertiary)", lineHeight: 1,
        }}>
          Weather
        </p>
        {state.offline && <SparkIcon.WiFiOff size={10} color="var(--spark-text-tertiary)" />}
      </div>

      {/* Hero graphic */}
      <div style={{ marginBottom: "var(--spark-space-3)" }}>
        <WeatherGraphic condition={state.condition} />
      </div>

      {/* Divider */}
      <div style={{
        width: 28, height: 2, borderRadius: 2,
        background: "var(--spark-border-strong)",
        marginBottom: "var(--spark-space-3)", flexShrink: 0,
      }} />

      {/* Temperature */}
      {state.temperature !== null && (
        <p style={{
          fontSize: "clamp(18px, 3vw, 24px)", fontWeight: 700, lineHeight: 1,
          fontVariantNumeric: "tabular-nums",
          color: "var(--spark-text-primary)",
          fontFamily: "var(--spark-font-display)", letterSpacing: "-0.02em",
          marginBottom: "var(--spark-space-1)",
        }}>
          {state.temperature}°
        </p>
      )}

      {/* Condition */}
      <p style={{
        fontSize: "var(--spark-text-sm)", fontWeight: 500,
        color: "var(--spark-text-secondary)", lineHeight: 1.2, textAlign: "center",
      }}>
        {state.conditionLabel !== "—" ? state.conditionLabel : "Unavailable"}
      </p>
      <p style={{
        marginTop: "var(--spark-space-1)",
        fontSize: "var(--spark-text-xs)",
        color: "var(--spark-text-tertiary)", lineHeight: 1, textAlign: "center",
      }}>
        {state.location}
      </p>
    </SparkCard>
  );
}
