# ADR-006: Fault containment and boot-splash strategy

**Status:** Accepted

## Problem
SPARK boots unattended on a moving vehicle with no keyboard and no devtools. A crash in one App or
a failed Service must not blank or freeze the entire kiosk, and there must be some way to diagnose
what happened after the fact.

## Decision
1. **Per-app crash containment**: every App is mounted inside `LifecycleBoundary`
   (`core/LifecycleBoundary.tsx`), a React error boundary. A crashing App is replaced with a minimal
   fallback screen; the rest of the OS (status bar, dock, other apps) keeps working.
2. **Service init never blocks boot**: `serviceRegistry.register()` catches init failures per
   service and emits `service:failed` instead of throwing. One broken service degrades gracefully
   rather than halting startup.
3. **Event bus ring buffer**: the last 200 events are retained in memory
   (`eventBus.getRecentEvents()`) as the only available diagnostic trail without a devtools console.
4. **Boot splash (hardware, not yet implemented in this repo)**: a Plymouth framebuffer splash
   should run from power-on, before Chromium starts, so the boot animation is continuous from the
   moment the ignition is switched on rather than starting late after Chromium cold-starts. See the
   Raspberry Pi setup instructions in the top-level README.

## Consequences
Slightly more boilerplate per Service/App than a naive implementation. In exchange, a single bad
App or Service degrades instead of taking down the whole dashboard — non-negotiable for a device
with no physical debug access while in use.
