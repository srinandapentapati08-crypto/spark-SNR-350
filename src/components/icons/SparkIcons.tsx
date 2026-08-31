/**
 * SPARK OS Icon System
 * ─────────────────────────────────────────────────────────────────
 * Custom SVG icons designed specifically for SPARK OS.
 * NOT Lucide. NOT Heroicons. NOT Material.
 *
 * Design principles:
 *   • Rounded geometry — all joins are round
 *   • 2–2.25px stroke weight — heavier than web icons for gloved reading
 *   • Automotive proportions — wider, more stable silhouettes
 *   • Consistent optical weight across all sizes
 *   • 24×24 viewBox, scalable via size prop
 *
 * Usage: <SparkIcon.Home size={22} color="var(--spark-accent)" />
 */

interface IconProps {
  size?: number;
  color?: string;
  style?: React.CSSProperties;
  className?: string;
}

const base = (size: number, color: string): React.SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: color,
  strokeWidth: 2.1,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

// ─── Home ─────────────────────────────────────────────────────────
// Rounded house with a subtle peak — more architectural than Lucide's

export function Home({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M3 10.5L12 3l9 7.5V21a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V10.5z" />
      <path d="M9 22V13h6v9" />
    </svg>
  );
}

// ─── Music ────────────────────────────────────────────────────────
// Double eighth note — reads as "music" instantly at small sizes

export function Music({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M9 18V6l12-2v12" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

// ─── Maps / Navigation ────────────────────────────────────────────
// Clean compass/navigation arrow — more precise than a pin

export function Maps({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <polygon points="12 2 15.5 15.5 12 13 8.5 15.5 12 2" />
      <circle cx="12" cy="20" r="2" />
      <path d="M12 13v5" />
    </svg>
  );
}

// ─── Settings / Tuning ───────────────────────────────────────────
// Three horizontal sliders — reads as "tuning" not "gear"

export function Settings({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
      <circle cx="8" cy="7" r="2" fill={color} stroke="none" />
      <circle cx="15" cy="12" r="2" fill={color} stroke="none" />
      <circle cx="10" cy="17" r="2" fill={color} stroke="none" />
    </svg>
  );
}

// ─── Motorcycle / Bike ────────────────────────────────────────────
// Simplified side profile — unmistakably a motorcycle

export function Motorcycle({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <circle cx="5.5" cy="16" r="3" />
      <circle cx="18.5" cy="16" r="3" />
      <path d="M8.5 16H13l2-6h3" />
      <path d="M13 16l-2-5" />
      <path d="M15.5 5h2.5l1 3" />
      <path d="M11 10l-2.5 2" />
    </svg>
  );
}

// ─── Fuel ─────────────────────────────────────────────────────────
// Fuel canister — more automotive than a generic droplet

export function Fuel({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <rect x="4" y="8" width="10" height="13" rx="2" />
      <path d="M8 8V5h2v3" />
      <path d="M14 10h2a2 2 0 0 1 2 2v2a1 1 0 0 0 2 0V8l-2-2" />
      <line x1="7" y1="13" x2="11" y2="13" />
    </svg>
  );
}

// ─── Range / Distance ─────────────────────────────────────────────
// Road perspective — immediately reads as "distance"

export function Range({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M3 19c0-5 3-9 9-9s9 4 9 9" />
      <path d="M7 19c0-3 2.2-5 5-5s5 2 5 5" />
      <circle cx="12" cy="19" r="1.5" fill={color} stroke="none" />
    </svg>
  );
}

// ─── Battery ──────────────────────────────────────────────────────

export function Battery({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <rect x="2" y="8" width="16" height="8" rx="2" />
      <path d="M18 11v2h2a1 1 0 0 0 1-1v0a1 1 0 0 0-1-1h-2z" />
      <line x1="6" y1="12" x2="10" y2="12" />
      <line x1="8" y1="10" x2="8" y2="14" />
    </svg>
  );
}

// ─── Tyre ─────────────────────────────────────────────────────────

export function Tyre({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="3" x2="12" y2="8" />
      <line x1="12" y1="16" x2="12" y2="21" />
      <line x1="3" y1="12" x2="8" y2="12" />
      <line x1="16" y1="12" x2="21" y2="12" />
    </svg>
  );
}

// ─── Temperature / Engine ─────────────────────────────────────────

export function Temperature({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z" />
    </svg>
  );
}

// ─── Search ───────────────────────────────────────────────────────

export function Search({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="M16.5 16.5L21 21" />
    </svg>
  );
}

// ─── Close / X ────────────────────────────────────────────────────

export function Close({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

// ─── Bluetooth ────────────────────────────────────────────────────

export function Bluetooth({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M6.5 6.5L17.5 17.5l-5.5 5V3l5.5 5L6.5 17.5" />
    </svg>
  );
}

// ─── WiFi ─────────────────────────────────────────────────────────

export function WiFi({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M5 12.55a11 11 0 0 1 14.08 0" />
      <path d="M1.42 9a16 16 0 0 1 21.16 0" />
      <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
      <circle cx="12" cy="20" r="1.5" fill={color} stroke="none" />
    </svg>
  );
}

// ─── WiFi Off ─────────────────────────────────────────────────────

export function WiFiOff({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <line x1="2" y1="2" x2="22" y2="22" />
      <path d="M8.5 16.5a5 5 0 0 1 7 0" />
      <path d="M5 12.55A11 11 0 0 1 14 9" />
      <path d="M1.42 9a16 16 0 0 1 3.97-2.48" />
      <path d="M19.42 9a16 16 0 0 0-8.86-3.57" />
      <circle cx="12" cy="20" r="1.5" fill={color} stroke="none" />
    </svg>
  );
}

// ─── GPS / Location ───────────────────────────────────────────────

export function GPS({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      <circle cx="12" cy="12" r="8" strokeOpacity={0.35} />
    </svg>
  );
}

// ─── Navigate / Arrow ─────────────────────────────────────────────

export function Navigate({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <polygon points="3 11 22 2 13 21 11 13 3 11" />
    </svg>
  );
}

// ─── Pin / Destination ────────────────────────────────────────────

export function Pin({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  );
}

// ─── Clock / Time ─────────────────────────────────────────────────

export function Clock({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15.5 15.5" />
    </svg>
  );
}

// ─── Sun ──────────────────────────────────────────────────────────

export function Sun({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="2" x2="12" y2="5" />
      <line x1="12" y1="19" x2="12" y2="22" />
      <line x1="4.22" y1="4.22" x2="6.34" y2="6.34" />
      <line x1="17.66" y1="17.66" x2="19.78" y2="19.78" />
      <line x1="2" y1="12" x2="5" y2="12" />
      <line x1="19" y1="12" x2="22" y2="12" />
      <line x1="4.22" y1="19.78" x2="6.34" y2="17.66" />
      <line x1="17.66" y1="6.34" x2="19.78" y2="4.22" />
    </svg>
  );
}

// ─── Cloud ────────────────────────────────────────────────────────

export function Cloud({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
    </svg>
  );
}

// ─── Rain ─────────────────────────────────────────────────────────

export function Rain({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M20 16.2A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25" />
      <line x1="8" y1="19" x2="8" y2="23" />
      <line x1="12" y1="17" x2="12" y2="21" />
      <line x1="16" y1="19" x2="16" y2="23" />
    </svg>
  );
}

// ─── Thunder ──────────────────────────────────────────────────────

export function Thunder({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M19 16.9A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25" />
      <polyline points="13 11 10 17 14 17 11 23" />
    </svg>
  );
}

// ─── Wind ─────────────────────────────────────────────────────────

export function Wind({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2" />
    </svg>
  );
}

// ─── Humidity / Droplet ───────────────────────────────────────────

export function Droplet({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0L12 2.69z" />
    </svg>
  );
}

// ─── Check / Success ──────────────────────────────────────────────

export function CheckCircle({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

// ─── Warning / Alert ──────────────────────────────────────────────

export function AlertTriangle({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

// ─── Refresh / Scan ───────────────────────────────────────────────

export function Refresh({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </svg>
  );
}

// ─── Lock ─────────────────────────────────────────────────────────

export function Lock({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

// ─── Info ─────────────────────────────────────────────────────────

export function Info({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="8.01" strokeWidth={2.5} />
      <line x1="12" y1="12" x2="12" y2="16" />
    </svg>
  );
}

// ─── Monitor / Display ────────────────────────────────────────────

export function Monitor({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
      <line x1="8" y1="21" x2="16" y2="21" />
      <line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  );
}

// ─── Microphone ───────────────────────────────────────────────────

export function Mic({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

// ─── Library ──────────────────────────────────────────────────────

export function Library({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M2 4h4v16H2zM10 4h4v16h-4z" />
      <path d="M17.36 4.23l3.88 14.49-3.86 1.04L13.5 5.27z" />
    </svg>
  );
}

// ─── Play ─────────────────────────────────────────────────────────

export function Play({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <polygon points="5 3 19 12 5 21 5 3" fill={color} stroke="none" />
    </svg>
  );
}

// ─── Pause ────────────────────────────────────────────────────────

export function Pause({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <rect x="6" y="4" width="4" height="16" rx="1.5" fill={color} stroke="none" />
      <rect x="14" y="4" width="4" height="16" rx="1.5" fill={color} stroke="none" />
    </svg>
  );
}

// ─── Skip Back ────────────────────────────────────────────────────

export function SkipBack({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <polygon points="19 20 9 12 19 4 19 20" fill={color} stroke="none" />
      <line x1="5" y1="4" x2="5" y2="20" strokeWidth={2.5} />
    </svg>
  );
}

// ─── Skip Forward ─────────────────────────────────────────────────

export function SkipForward({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <polygon points="5 4 15 12 5 20 5 4" fill={color} stroke="none" />
      <line x1="19" y1="4" x2="19" y2="20" strokeWidth={2.5} />
    </svg>
  );
}

// ─── Gear / RPM ───────────────────────────────────────────────────

export function Gear({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <path d="M12 2l1.5 3.5L17 4l.5 3.5 3.5.5-1.5 3 2.5 2.5-2.5 2.5 1.5 3-3.5.5L17 20l-3.5-1.5L12 22l-1.5-3.5L7 20l-.5-3.5-3.5-.5 1.5-3L2 10l2.5-2.5L3 4.5 6.5 4 7 .5l3.5 1.5z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

// ─── Activity / RPM gauge ─────────────────────────────────────────

export function Activity({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}

// ─── Arrow Right ──────────────────────────────────────────────────

export function ArrowRight({ size = 24, color = "currentColor", style, className }: IconProps) {
  return (
    <svg {...base(size, color)} style={style} className={className}>
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="13 6 19 12 13 18" />
    </svg>
  );
}

// ─── Named export bundle ─────────────────────────────────────────

export const SparkIcon = {
  Home,
  Music,
  Maps,
  Settings,
  Motorcycle,
  Fuel,
  Range,
  Battery,
  Tyre,
  Temperature,
  Search,
  Close,
  Bluetooth,
  WiFi,
  WiFiOff,
  GPS,
  Navigate,
  Pin,
  Clock,
  Sun,
  Cloud,
  Rain,
  Thunder,
  Wind,
  Droplet,
  CheckCircle,
  AlertTriangle,
  Refresh,
  Lock,
  Info,
  Monitor,
  Mic,
  Library,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Gear,
  Activity,
  ArrowRight,
};
