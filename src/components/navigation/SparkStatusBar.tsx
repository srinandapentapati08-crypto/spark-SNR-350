import { useEffect, useMemo, useRef, useState } from "react";
import { useOsStore } from "../../core/osStore";
import { useBluetooth } from "../../hooks/useBluetooth";
import { useNavigation } from "../../hooks/useNavigation";
import { useVehicle } from "../../hooks/useVehicle";
import { useAuth } from "../../hooks/useAuth";
import { getGreeting } from "../../utils/greeting";
import { SparkIcon } from "../icons/SparkIcons";

// ─── Status chip ──────────────────────────────────────────────────

function StatusChip({
  icon,
  label,
  active,
  activeColor,
  title,
}: {
  icon:        React.ReactNode;
  label:       string;
  active:      boolean;
  activeColor: string;
  title?:      string;
}) {
  return (
    <div
      title={title}
      style={{
        display:    "flex",
        alignItems: "center",
        gap:        4,
        opacity:    active ? 1 : 0.4,
        transition: "opacity 300ms var(--spark-ease)",
      }}
    >
      <span style={{
        display:    "flex",
        alignItems: "center",
        color:      active ? activeColor : "var(--spark-text-tertiary)",
        transition: "color 300ms var(--spark-ease)",
      }}>
        {icon}
      </span>
      <span style={{
        fontSize:      9.5,
        fontWeight:    600,
        letterSpacing: "0.06em",
        color:         active ? activeColor : "var(--spark-text-tertiary)",
        transition:    "color 300ms var(--spark-ease)",
        lineHeight:    1,
      }}>
        {label}
      </span>
    </div>
  );
}

// ─── Auth button ──────────────────────────────────────────────────

function AuthButton() {
  const { state, signIn, signOut } = useAuth();
  const user = state.user;

  if (state.status === "authenticating") {
    return (
      <div style={{
        width: 24, height: 24, borderRadius: "50%",
        border: "2px solid var(--spark-border)",
        borderTopColor: "var(--spark-accent)",
        animation: "spark-spin-cw 700ms linear infinite",
      }} />
    );
  }

  if (state.status === "authenticated" && user) {
    return (
      <button
        onClick={signOut}
        title={`Signed in as ${user.email ?? user.name} · Click to sign out`}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          width: 26, height: 26, borderRadius: "50%", overflow: "hidden",
          border: "1.5px solid var(--spark-accent)", cursor: "pointer",
          background: "var(--spark-surface-raised)", flexShrink: 0, padding: 0,
        }}
      >
        {user.avatarUrl
          ? <img src={user.avatarUrl} alt={user.displayName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          : <span style={{ fontSize: 10, fontWeight: 700, color: "var(--spark-accent)" }}>{user.displayName.charAt(0).toUpperCase()}</span>
        }
      </button>
    );
  }

  return (
    <button
      onClick={signIn}
      title="Sign in with Google"
      style={{
        height: 24, padding: "0 10px",
        borderRadius: "var(--spark-r-full)",
        background: "var(--spark-accent-muted)",
        border: "1px solid var(--spark-border-focus)",
        color: "var(--spark-accent)",
        fontSize: 10, fontWeight: 600, letterSpacing: "0.06em",
        cursor: "pointer", whiteSpace: "nowrap",
      }}
    >
      Sign in
    </button>
  );
}

// ─── SparkStatusBar ──────────────────────────────────────────────

export function SparkStatusBar() {
  const theme    = useOsStore((s) => s.theme);
  const setTheme = useOsStore((s) => s.setTheme);
  const user     = useOsStore((s) => s.user);
  const { state: bt      } = useBluetooth();
  const { state: nav     } = useNavigation();
  const { state: vehicle } = useVehicle();

  const [time, setTime] = useState(() => new Date());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    timerRef.current = setInterval(() => setTime(new Date()), 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  const greeting = useMemo(() => getGreeting(time), [time]);
  const timeStr  = time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const btOn  = bt.connectedDevices.length > 0;
  // GPS is a vehicle instrument — only meaningful when the ECU is connected.
  // Browser geolocation may always be available, but that's not what GPS
  // means in the context of a motorcycle OS.
  const gpsOn = vehicle.connected && nav.gpsAvailable;

  return (
    <header
      style={{
        position: "relative", zIndex: 20,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        height: "var(--spark-statusbar-h)",
        paddingLeft: "var(--spark-space-6)",
        paddingRight: "var(--spark-space-5)",
        background: "var(--spark-surface)",
        borderBottom: "1px solid var(--spark-border)",
        backdropFilter: "blur(var(--spark-blur))",
        WebkitBackdropFilter: "blur(var(--spark-blur))",
        flexShrink: 0,
      }}
    >
      {/* Left: wordmark + greeting */}
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{
          fontSize: "var(--spark-text-md)", fontWeight: 700, letterSpacing: "0.28em",
          color: "var(--spark-text-primary)",
          fontFamily: "var(--spark-font-display)", lineHeight: 1,
        }}>
          SPARK
        </span>
        <span style={{
          fontSize: "var(--spark-text-xs)", fontWeight: 400, letterSpacing: "0.04em",
          color: "var(--spark-text-tertiary)", lineHeight: 1,
        }}>
          {greeting}, {user.displayName}
        </span>
      </div>

      {/* Center: clock */}
      <div style={{
        position: "absolute", left: "50%", transform: "translateX(-50%)",
        fontSize: "clamp(16px, 2.4vw, 22px)", fontWeight: 600,
        color: "var(--spark-text-primary)",
        fontFamily: "var(--spark-font-display)",
        letterSpacing: "0.04em",
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
      }}>
        {timeStr}
      </div>

      {/* Right: status + auth + theme */}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--spark-space-4)" }}>
        <StatusChip
          icon={<SparkIcon.Bluetooth size={11} />}
          label="BT"
          active={btOn}
          activeColor="var(--spark-accent)"
          title={btOn ? `BT: ${bt.connectedDevices[0]?.name}` : "Bluetooth"}
        />
        <StatusChip
          icon={<SparkIcon.GPS size={11} />}
          label="GPS"
          active={gpsOn}
          activeColor="var(--spark-success)"
          title={gpsOn ? "GPS active" : "GPS — connect vehicle"}
        />

        <AuthButton />

        <button
          onClick={() => setTheme(theme === "vehicle" ? "indoor" : "vehicle")}
          title="Toggle theme"
          style={{
            height: "clamp(20px, 3svh, 26px)", padding: "0 var(--spark-space-3)",
            borderRadius: "var(--spark-r-full)",
            background: "var(--spark-surface-raised)",
            border: "1px solid var(--spark-border)",
            color: "var(--spark-text-tertiary)",
            fontSize: "var(--spark-text-xs)", fontWeight: 600, letterSpacing: "0.06em",
            cursor: "pointer",
          }}
        >
          {theme === "vehicle" ? "DAY" : "INDOOR"}
        </button>
      </div>
    </header>
  );
}
