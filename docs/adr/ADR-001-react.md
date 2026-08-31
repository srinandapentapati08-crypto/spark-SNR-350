# ADR-001: React for the UI layer

**Status:** Accepted

## Problem
Need a UI framework for a kiosk OS shell that will eventually target multiple form factors.

## Alternatives
- Qt/QML — native, fast, but steep learning curve and slower iteration for a small team.
- Vue — comparable to React, no strong reason to prefer.
- React — team familiarity, largest ecosystem, fastest v0.1 iteration speed.

## Decision
React + TypeScript + Vite for Build 0.1.0 and the foreseeable future.

## Reason
Fastest path to a working prototype with a team that already knows it. The Core/Platform/Service
boundaries mean the UI framework is a replaceable detail, not an architectural commitment.

## Consequences
Chromium is required as a runtime (see ADR-005) which is heavier than a native toolkit. Revisit
only if boot-time or resource constraints on real hardware prove this untenable.
