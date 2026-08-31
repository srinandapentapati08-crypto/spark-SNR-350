import { useMemo, useState, useEffect } from "react";
import { useOsStore } from "../../core/osStore";
import { getGreeting } from "../../utils/greeting";

export function GreetingCard() {
  const user = useOsStore((s) => s.user);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const greeting = useMemo(() => getGreeting(now), [now]);

  const date = now.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <section style={{ paddingTop: "var(--spark-space-1)", paddingBottom: "var(--spark-space-1)" }}>
      <h1
        style={{
          fontSize:      "clamp(18px, 3.2vw, 26px)",
          fontWeight:    700,
          lineHeight:    1.2,
          color:         "var(--spark-text-primary)",
          fontFamily:    "var(--spark-font-display)",
          letterSpacing: "-0.01em",
        }}
      >
        {greeting},{" "}
        <span
          style={{
            background:           "linear-gradient(110deg, var(--spark-accent), var(--spark-accent-2))",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor:  "transparent",
            backgroundClip:       "text",
          }}
        >
          {user.displayName}
        </span>
        .
      </h1>
      <p
        style={{
          marginTop:     "var(--spark-space-1)",
          fontSize:      "var(--spark-text-sm)",
          fontWeight:    500,
          color:         "var(--spark-text-tertiary)",
          letterSpacing: "0.02em",
        }}
      >
        {date}
      </p>
    </section>
  );
}
