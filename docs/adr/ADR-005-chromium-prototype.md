# ADR-005: Chromium Kiosk as prototype runtime, not a final decision

**Status:** Accepted (temporary — revisit trigger below)

## Problem
Need a runtime to display the React app fullscreen on the Pi with no window chrome.

## Alternatives
- WPE WebKit — purpose-built for embedded Linux, much smaller footprint, faster start. Preferred
  long-term candidate but adds toolchain complexity we don't want during UI-iteration-heavy 0.1.0.
- Tauri — native shell + WebView, smaller than Chromium, but introduces a Rust build step.
- Full Chromium in kiosk mode — heaviest option, but zero new tooling; what the team already knows.

## Decision
Chromium kiosk mode for Build 0.1.0 through at least 0.2.0.

## Reason
Fastest iteration during the phase where the UI itself is still changing daily. Runtime weight is
not yet the bottleneck; developer velocity is.

## Revisit trigger
Re-evaluate this decision when either:
1. Cold boot (power-on to interactive Home screen) exceeds ~8 seconds on real Pi hardware, or
2. Build 0.3.0 (hardware integration) begins, since that's when resource headroom starts to matter.

## Consequences
Boot time on real hardware will be worse than a native/WPE runtime until this is revisited. Do not
let "prototype" quietly become "permanent" without hitting one of the triggers above.
