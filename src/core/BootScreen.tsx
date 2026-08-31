/**
 * BootScreen — SPARK OS v3
 * ─────────────────────────────────────────────────────────────────
 * Premium motorcycle OS boot sequence.
 *
 * Layout:
 *   • Circular progress ring with glow — scales with viewport.
 *   • Inside the ring: ⚡ · SPARK · SNR-350 · status text.
 *   • SPARK acronym list fades in one row at a time.
 *       S  System
 *       P  Personalized
 *       A  Assistance
 *       R  Reasoning
 *       K  Knowledge
 *     Each row is just a letter and a word — nothing more.
 *   • SYSTEM READY + tagline on completion.
 *   • Signature collapse: ring shrinks to a blue pulse that
 *     dissolves into the dashboard accent glow.
 *
 * Animation philosophy: calm, premium, deliberate. No loading bars,
 * no tick marks, no state machines. Just text fading in quietly.
 *
 * All animations: plain CSS. No framer-motion.
 */

import { useEffect, useMemo, useRef, useState, useCallback } from "react";

// ─── Build meta ──────────────────────────────────────────────────

const BUILD_NUMBER = "0341";
const VERSION      = "0.3";

// ─── SPARK acronym rows ──────────────────────────────────────────

const ACRONYM_ROWS = [
  { id: "auth",      letter: "S", word: "System"       },
  { id: "settings",  letter: "P", word: "Personalized" },
  { id: "vehicle",   letter: "A", word: "Assistance"   },
  { id: "bluetooth", letter: "R", word: "Reasoning"    },
  { id: "wifi",      letter: "K", word: "Knowledge"    },
] as const;

// Time between each row fading in (ms)
const ROW_STAGGER_MS = 1400;

// When the ring begins filling — the first row's push() fires at this
// offset, which is also exactly when the bike charge-in and the ring's
// progress arc both start moving from empty.
const ROWS_START_MS = 3200;

// Total time for the ring to go from 0% to 100%: each of the five
// rows bumps progress on its own push, and the ring's own
// stroke-dashoffset transition takes 1000ms to settle after the
// final bump. The bike's clip-path reveal is driven by this exact
// same duration so both finish on the same frame.
const FILL_DURATION_MS = (ACRONYM_ROWS.length - 1) * ROW_STAGGER_MS + 1000;


// ─── Ring geometry ────────────────────────────────────────────────

const VB   = 280;
const CX   = VB / 2;
const CY   = VB / 2;
const R    = 118;
const CIRC = 2 * Math.PI * R;

// ─── SparkBolt ────────────────────────────────────────────────────

function SparkBolt({ visible }: { visible: boolean }) {
  return (
    <svg viewBox="0 0 22 28" fill="none" aria-hidden style={{
      width: "clamp(14px, 2.2vw, 22px)", height: "auto", flexShrink: 0,
      opacity:    visible ? 1 : 0,
      transform:  visible ? "scale(1)" : "scale(0.7)",
      transition: "opacity 900ms var(--spark-ease), transform 900ms var(--spark-ease)",
      filter:     "drop-shadow(0 0 6px rgba(79,140,255,0.85))",
    }}>
      <path d="M15 2L3 15h9L7 26" stroke="white" strokeWidth="2.5"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ─── BikeCharge ───────────────────────────────────────────────────
// Sits between the bolt and the SPARK wordmark. Reveals left-to-right
// via a single continuous clip-path transition — not stepped — timed
// to start the instant the ring starts filling and finish exactly
// when the ring completes, so both read as one unified power-up
// instead of two independently-timed animations. A synced "electric
// current" bar rides the reveal edge for the same duration.

function BikeCharge({ charging, durationMs }: {
  charging: boolean; durationMs: number;
}) {
  return (
    <div style={{
      position: "relative",
      // Sized off svh, like the ring wrap itself (`clamp(180px, 38svh,
      // 280px)`), not vw. The ring's diameter tracks viewport HEIGHT,
      // so the bike must shrink on that same axis to stay
      // proportionate — sizing it off vw instead made it grow *larger*
      // on wide-but-short screens (e.g. the 800×480 landscape target)
      // at exactly the moment the ring itself was shrinking toward its
      // floor, pushing the status text outside the ring.
      width:  "clamp(38px, 8.5svh, 64px)",
      margin: "clamp(1px, 0.35svh, 4px) 0",
      overflow: "hidden",
    }}>
      <img
        src="/spark-bike-meteor350.webp"
        alt="Royal Enfield Meteor 350"
        style={{
          display: "block", width: "100%", height: "auto",
          clipPath:   charging ? "inset(0 0% 0 0)" : "inset(0 100% 0 0)",
          transition: `clip-path ${durationMs}ms linear`,
        }}
      />
      {charging && (
        <div aria-hidden style={{
          position: "absolute", top: "-10%", bottom: "-10%",
          width: "14px", left: "-14px",
          background: "linear-gradient(90deg, transparent, rgba(150,220,255,0.95), rgba(103,223,255,0.55), transparent)",
          filter:  "blur(2px)",
          opacity: 0,
          pointerEvents: "none",
          animation: `spark-bike-current-sweep ${durationMs}ms linear forwards`,
        }} />
      )}
    </div>
  );
}


// ─── ReadyBloom ───────────────────────────────────────────────────
// One-shot pulse circle — mounts, plays the animation, then removes
// itself via onAnimationEnd so it never leaves a persistent outline.
function ReadyBloom({ r, cx, cy }: { r: number; cx: number; cy: number }) {
  const [mounted, setMounted] = useState(true);
  if (!mounted) return null;
  return (
    <circle cx={cx} cy={cy} r={r} fill="none"
      stroke="rgba(103,223,255,0.50)" strokeWidth={5}
      style={{
        // Without this, SVG shapes default to scaling from the
        // viewport's top-left corner (0,0), not their own center —
        // the bloom would balloon lopsided toward one corner instead
        // of expanding as a clean, symmetric ring around the inner
        // one. This is the fix: scale from the circle's actual center.
        transformOrigin: `${cx}px ${cy}px`,
        animation: "spark-ready-pulse 1600ms var(--spark-ease) forwards",
      }}
      onAnimationEnd={() => setMounted(false)}
    />
  );
}

// ─── ProgressRing ─────────────────────────────────────────────────
// Only mounted when visible=true so the CSS orbit animation always
// starts fresh from the correct position — no mid-cycle retrace.

function ProgressRing({ visible, progress, complete }: {
  visible: boolean; progress: number; complete: boolean;
}) {
  // `ticks` must be computed unconditionally, before the `visible`
  // early-return below — a hook called only on some render paths is
  // a real Rules-of-Hooks violation (oxlint correctly flags this),
  // not just a style nit. It happened to not visibly break in
  // manual testing, but relying on that is fragile — this is the
  // correct fix, not a stylistic preference.
  const ticks = useMemo(() => Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * 2 * Math.PI - Math.PI / 2;
    const isMajor = i % 6 === 0;
    const r0 = R + 10 - (isMajor ? 8 : 4);
    const r1 = R + 10;
    return {
      x1: CX + r0 * Math.cos(a), y1: CY + r0 * Math.sin(a),
      x2: CX + r1 * Math.cos(a), y2: CY + r1 * Math.sin(a),
      isMajor,
    };
  }), []);

  if (!visible) return null; // unmounted until ring is meant to appear

  const clamped = Math.min(1, Math.max(0, progress));
  const offset = CIRC * (1 - clamped);

  // Leading-tip position — same angle convention as `ticks` below
  // (angle 0 = top, increases clockwise), matching where the CSS
  // `rotate(-90deg)` on the progress circle visually starts and
  // sweeps. This is what makes the glow track the actual drawing
  // edge instead of being a second, independently-orbiting ring.
  const tipAngle = clamped * 2 * Math.PI - Math.PI / 2;
  const tipX = CX + R * Math.cos(tipAngle);
  const tipY = CY + R * Math.sin(tipAngle);

  return (
    <div aria-hidden style={{
      position: "absolute", inset: 0,
      display: "flex", alignItems: "center", justifyContent: "center",
      // Fades in from 0 on mount — no translateY, ring appears in place
      animation: "spark-ring-fade-in 1200ms var(--spark-ease) both",
      pointerEvents: "none",
    }}>
      <svg viewBox={`0 0 ${VB} ${VB}`} style={{ width: "100%", height: "100%" }}>
        <defs>
          <linearGradient id="bp-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%"   stopColor="#4F8CFF" />
            <stop offset="100%" stopColor="#67DFFF" />
          </linearGradient>
          <radialGradient id="bp-tip-glow">
            <stop offset="0%"   stopColor="rgba(147,214,255,0.95)" />
            <stop offset="60%"  stopColor="rgba(103,223,255,0.35)" />
            <stop offset="100%" stopColor="rgba(103,223,255,0)" />
          </radialGradient>
        </defs>

        {/* Tick marks — static, decorative frame. No independent
            rotation: with the progress arc now the only moving
            element, a second slowly-spinning ring (even a subtle
            one) reads as competing motion rather than one clear
            loading indicator. */}
        <g>
          {ticks.map((t, i) => (
            <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2}
              stroke="rgba(79,140,255,0.14)"
              strokeWidth={t.isMajor ? 1.2 : 0.6} />
          ))}
        </g>

        {/* Track */}
        <circle cx={CX} cy={CY} r={R} fill="none"
          stroke="rgba(79,140,255,0.08)" strokeWidth={1.3} />

        {/*
          THE single ring. Progress fill draws from 0% to 100% via
          stroke-dashoffset — this is now the only animating ring.
          The drop-shadow gives the completed arc a soft, steady
          illumination along its whole length (not just the tip).
        */}
        <circle cx={CX} cy={CY} r={R} fill="none" stroke="url(#bp-grad)"
          strokeWidth={2.2} strokeLinecap="round"
          strokeDasharray={CIRC} strokeDashoffset={offset}
          style={{
            transform: "rotate(-90deg)", transformOrigin: `${CX}px ${CY}px`,
            transition: "stroke-dashoffset 1000ms var(--spark-ease-out)",
            filter: "drop-shadow(0 0 6px rgba(79,140,255,0.5))",
          }}
        />

        {/*
          Leading-edge glow — a small bright point at the exact tip
          of the drawn arc, computed from the SAME progress value as
          the arc itself (not an independent animation). This is
          what makes the glow "follow the drawing edge": as progress
          increases, this dot's position is recalculated to match.
          Hidden once complete — ReadyBloom takes over as the
          completion flourish instead of a hot tip sitting at 12
          o'clock forever.
        */}
        {!complete && clamped > 0.01 && (
          <circle cx={tipX} cy={tipY} r={7} fill="url(#bp-tip-glow)"
            style={{ transition: "cx 1000ms var(--spark-ease-out), cy 1000ms var(--spark-ease-out)" }}
          />
        )}

        {/* Ready bloom — one-shot pulse, removed after animation */}
        {complete && <ReadyBloom r={R} cx={CX} cy={CY} />}
      </svg>
    </div>
  );
}

// ─── RingInterior ─────────────────────────────────────────────────

function RingInterior({ boltVisible, wordVisible, statusText, statusKey, bikeCharging, bikeFillDurationMs }: {
  boltVisible: boolean; wordVisible: boolean;
  statusText: string;   statusKey: number;
  bikeCharging: boolean; bikeFillDurationMs: number;
}) {
  return (
    <div style={{
      position: "relative", zIndex: 1,
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      width: "58%", textAlign: "center",
    }}>
      <SparkBolt visible={boltVisible} />

      <BikeCharge charging={bikeCharging} durationMs={bikeFillDurationMs} />

      {/* SPARK wordmark */}
      <h1 style={{
        marginTop: "clamp(5px, 1svh, 10px)",
        fontSize: "clamp(18px, 4vw, 30px)",
        fontWeight: 700, letterSpacing: "0.04em",
        color: "var(--spark-text-primary)",
        fontFamily: "var(--spark-font-display)", lineHeight: 1,
        opacity: wordVisible ? 1 : 0,
        transform: wordVisible ? "translateY(0)" : "translateY(8px)",
        transition: "opacity 900ms var(--spark-ease), transform 900ms var(--spark-ease)",
      }}>
        SPARK
      </h1>

      {/* SNR-350 */}
      <p style={{
        marginTop: "clamp(3px, 0.5svh, 5px)",
        fontSize: "clamp(7px, 1.1vw, 10px)",
        fontWeight: 600, letterSpacing: "0.18em", textTransform: "uppercase",
        color: "rgba(91,147,255,0.65)",
        fontFamily: "var(--spark-font-mono)", lineHeight: 1,
        opacity: wordVisible ? 1 : 0,
        transition: "opacity 900ms var(--spark-ease) 150ms",
        whiteSpace: "nowrap",
      }}>
        SNR-350
      </p>

      {/* Status text — re-keyed so it cross-fades */}
      <p key={statusKey} style={{
        marginTop: "clamp(6px, 1.1svh, 10px)",
        fontSize: "clamp(6.5px, 1vw, 9.5px)",
        fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase",
        color: "var(--spark-text-tertiary)",
        fontFamily: "var(--spark-font-mono)", lineHeight: 1,
        opacity: wordVisible ? 1 : 0,
        animation: wordVisible ? "spark-status-in 700ms var(--spark-ease) both" : "none",
        whiteSpace: "nowrap",
      }}>
        {statusText}
      </p>
    </div>
  );
}

// ─── AcronymList ──────────────────────────────────────────────────
// Pure display — rows fade in one by one, centred under the ring.
// Only rendered once at least one row is visible so no phantom space
// appears before the first row fades in.

function AcronymList({ visibleCount }: { visibleCount: number }) {
  return (
    <div style={{
      display:       "flex",
      flexDirection: "column",
      alignItems:    "center",
      gap:           "clamp(10px, 1.8svh, 16px)",
      width:         "100%",
    }}>
      {ACRONYM_ROWS.map((row, i) => {
        const isVisible = i < visibleCount;
        return (
          <div
            key={row.id}
            style={{
              display:             "grid",
              gridTemplateColumns: "clamp(22px, 3vw, 32px) 1fr",
              alignItems:         "baseline",
              columnGap:           "clamp(16px, 2.8vw, 32px)",
              width:               "clamp(160px, 28vw, 240px)",
              opacity:             isVisible ? 1 : 0,
              transform:           isVisible ? "translateY(0)" : "translateY(6px)",
              transition:          isVisible
                ? "opacity 900ms var(--spark-ease), transform 900ms var(--spark-ease)"
                : "none",
              pointerEvents:       "none",
            }}
          >
            {/* Letter — right-aligned in its fixed column. Bumped
                size/weight and added a soft glow so it reads
                immediately, without changing the accent hue itself
                (glow uses the same --spark-accent token, just at
                low opacity, so this still respects theming). */}
            <span style={{
              fontSize:   "clamp(16px, 2.6vw, 24px)",
              fontWeight: 800,
              color:      "var(--spark-accent)",
              fontFamily: "var(--spark-font-display)",
              lineHeight: 1,
              textAlign:  "right",
              textShadow: "0 0 10px color-mix(in srgb, var(--spark-accent) 55%, transparent)",
            }}>
              {row.letter}
            </span>

            {/* Word — left-aligned, consistent start position across
                all rows (guaranteed by the shared gridTemplateColumns
                below, not manual spacing). Sized down and lightened
                further so it reads as a quiet label under the letter,
                not competing with it. */}
            <span style={{
              fontSize:      "clamp(8px, 1.15vw, 11px)",
              fontWeight:    400,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color:         "var(--spark-text-tertiary)",
              fontFamily:    "var(--spark-font-mono)",
              lineHeight:    1,
              opacity:       0.78,
            }}>
              {row.word}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ─── SystemReadyBanner ────────────────────────────────────────────

function SystemReadyBanner({ visible }: { visible: boolean }) {
  return (
    <div style={{
      marginTop:   "clamp(20px, 3.5svh, 36px)",
      textAlign:   "center",
      opacity:     visible ? 1 : 0,
      transform:   visible ? "translateY(0)" : "translateY(10px)",
      transition:  "opacity 900ms var(--spark-ease), transform 900ms var(--spark-ease)",
      pointerEvents: "none",
    }}>
      <p style={{
        fontSize:      "clamp(9px, 1.4vw, 11px)",
        fontWeight:    600,
        letterSpacing: "0.26em",
        textTransform: "uppercase",
        color:         "#2ED68A",
        fontFamily:    "var(--spark-font-mono)",
      }}>
        SYSTEM READY
      </p>
      <p style={{
        marginTop:     "clamp(6px, 1svh, 12px)",
        fontSize:      "clamp(10px, 1.5vw, 13px)",
        color:         "rgba(155,170,194,0.60)",
        fontFamily:    "var(--spark-font-body)",
        fontWeight:    400,
        letterSpacing: "0.01em",
        lineHeight:    1.5,
      }}>
        Every journey begins with a decision.
      </p>
    </div>
  );
}

// ─── BootScreen ──────────────────────────────────────────────────

export interface BootScreenProps {
  onCollapseComplete?: () => void;
}

export function BootScreen({ onCollapseComplete }: BootScreenProps) {
  // Entrance stage flags
  const [glowVisible, setGlowVisible] = useState(false);
  const [boltVisible, setBoltVisible] = useState(false);
  const [wordVisible, setWordVisible] = useState(false);
  const [ringVisible, setRingVisible] = useState(false);
  const [bikeCharging, setBikeCharging] = useState(false);

  // Acronym rows — visibleCount increments 0→5 as each row fades in
  const [visibleCount, setVisibleCount] = useState(0);

  // Ring progress 0–1 (mirrors visibleCount / total rows)
  const progress = useMemo(
    () => Math.min(1, visibleCount / ACRONYM_ROWS.length),
    [visibleCount]
  );

  // Status text inside the ring
  const STATUS_MAP = [
    "Initializing...",
    "System Online...",
    "Personalized...",
    "Assistance Ready...",
    "Reasoning Online...",
    "Knowledge Ready...",
  ];
  const [statusIdx, setStatusIdx] = useState(0);

  // Welcome / ready
  const [readyVisible, setReadyVisible] = useState(false);
  const [ringComplete, setRingComplete] = useState(false);

  // Collapse
  const [collapsing, setCollapsing] = useState(false);
  const [collapsed,  setCollapsed]  = useState(false);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const push = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timers.current.push(id);
    return id;
  }, []);

  // ── Cleanup ───────────────────────────────────────────────────
  useEffect(() => {
    const captured = timers.current;
    return () => captured.forEach(clearTimeout);
  }, []);

  // ── Full boot sequence — one self-contained clock ─────────────
  // Everything below — entrance, row stagger, ring completion, the
  // ready banner, the hold, and the collapse — is scheduled from a
  // single mount-time effect, on fixed offsets, exactly like the
  // reference HTML's playSequence(). Nothing here reads real
  // `bootPhase` any more.
  //
  // That used to be a real bug, not just a style choice: `bootPhase`
  // flips to "ready" as soon as the fast local services resolve
  // (see bootManager.ts) — typically ~1.5s in — which is long before
  // this animation has even finished staggering in the five acronym
  // rows (that alone runs until ~8.8s). With collapse previously
  // gated on that real signal, the collapse effect could fire while
  // the row-stagger timers (queued independently from mount) were
  // still running, and the two timelines fought each other: ring
  // completion, the ready banner, and the collapse could all start
  // before the rows had finished animating in.
  //
  // This is safe to fully decouple because App.tsx already mounts
  // VehicleShell (just invisible) for the entire duration — nothing
  // is actually waiting on this screen to determine real readiness;
  // it exists to be watched, not to gate anything. bootManager.ts's
  // own real ADR-013 completion logic is untouched and keeps running
  // independently in the background.
  useEffect(() => {
    push(() => setGlowVisible(true), 500);    // glow blooms
    push(() => setBoltVisible(true), 1100);   // lightning bolt
    push(() => setWordVisible(true), 1700);   // SPARK + SNR-350 + status
    push(() => setRingVisible(true), 2400);   // ring draws in

    // Bike starts charging in at the exact same moment the ring
    // starts filling — one continuous reveal, timed via
    // FILL_DURATION_MS to finish exactly when the ring finishes.
    push(() => setBikeCharging(true), ROWS_START_MS);

    // Stagger each acronym row in sequentially
    ACRONYM_ROWS.forEach((_, i) => {
      push(() => {
        setVisibleCount(i + 1);
        setStatusIdx(i + 1);
      }, ROWS_START_MS + i * ROW_STAGGER_MS);
    });

    const lastRowAt = ROWS_START_MS + (ACRONYM_ROWS.length - 1) * ROW_STAGGER_MS; // 8800ms
    push(() => setRingComplete(true), lastRowAt + 700);   // 9500ms
    push(() => setReadyVisible(true), lastRowAt + 1100);  // 9900ms

    // Hold "SYSTEM READY" on screen, then collapse into the dashboard.
    const readyHoldMs = lastRowAt + 1100 + 2200; // 12100ms
    push(() => setCollapsing(true), readyHoldMs);
    push(() => {
      setCollapsed(true);
      onCollapseComplete?.();
    }, readyHoldMs + 950 + 900); // 13950ms total
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (collapsed) return null;

  const statusText = STATUS_MAP[Math.min(statusIdx, STATUS_MAP.length - 1)];

  return (
    <div style={{
      position: "relative", height: "100%", width: "100%",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      overflow: "hidden", background: "#04070D",
      padding: "clamp(12px, 3svh, 32px) clamp(16px, 4vw, 48px)",
    }}>
      {/* Radial ambient glow */}
      <div aria-hidden style={{
        pointerEvents: "none", position: "absolute", inset: 0,
        background: "radial-gradient(ellipse 60% 50% at 50% 44%, rgba(79,140,255,0.09) 0%, transparent 100%)",
        opacity:    glowVisible ? 1 : 0,
        transition: "opacity 1400ms var(--spark-ease)",
      }} />

      {/* ── Main column ──────────────────────────────────────── */}
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        width: "100%", maxWidth: "clamp(300px, 70vw, 560px)",
        // Bright dissolve — no shrinking, just fades to white then transparent
        animation: collapsing ? "spark-boot-to-dash 950ms var(--spark-ease) forwards" : "none",
      }}>

        {/* Ring + interior */}
        <div style={{
          position: "relative",
          width:  "clamp(180px, 38svh, 280px)",
          height: "clamp(180px, 38svh, 280px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          flexShrink: 0,
        }}>
          <ProgressRing
            visible={ringVisible}
            progress={progress}
            complete={ringComplete}
          />
          <RingInterior
            boltVisible={boltVisible}
            wordVisible={wordVisible}
            statusText={statusText}
            statusKey={statusIdx}
            bikeCharging={bikeCharging}
            bikeFillDurationMs={FILL_DURATION_MS}
          />
        </div>

        {/* SPARK acronym list — only rendered once first row appears */}
        {visibleCount > 0 && (
          <div style={{
            marginTop: "clamp(20px, 3.5svh, 32px)",
            width: "100%",
          }}>
            <AcronymList visibleCount={visibleCount} />
          </div>
        )}

        {/* SYSTEM READY */}
        <SystemReadyBanner visible={readyVisible} />
      </div>

      {/* Footer */}
      <p style={{
        position: "absolute",
        bottom:   "clamp(10px, 2svh, 22px)",
        fontSize: "clamp(7px, 1vw, 9px)",
        fontWeight: 500, letterSpacing: "0.16em", textTransform: "uppercase",
        color:    "rgba(155,170,194,0.25)",
        fontFamily: "var(--spark-font-mono)",
        opacity:  wordVisible ? 1 : 0,
        transition: "opacity 900ms var(--spark-ease) 1600ms",
        textAlign: "center",
      }}>
        SPARK OS · Version {VERSION} · Build {BUILD_NUMBER}
      </p>
    </div>
  );
}
