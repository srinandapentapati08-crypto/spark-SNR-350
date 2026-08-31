# ADR-009: Home Screen Philosophy — Ride Readiness, Not App Launcher

**Status:** Accepted

## Problem
Early prototypes of Home were converging on an app launcher grid (icon + label tiles for every
app). This is how Android, iOS, and CarPlay all start. We explicitly rejected it.

## Decision
The Home screen answers exactly one question: **"Am I ready to ride?"**

It surfaces:
1. Personalized greeting + date
2. Weather (current conditions + ride advice)
3. Ride status (vehicle connected, safety checks)
4. Critical vehicle metrics (fuel, range, battery, tyres) — only if vehicle is connected
5. Quick Access to Maps, Music, Settings — three tiles, not an app grid

The dock handles all navigation. Home is not the navigation hub — it is the ride readiness hub.

## Why not an app launcher?
- The dock is always visible. A second row of app icons creates redundancy and clutter.
- Glancing at Home while stationary should answer "can I leave now?" — not "where are my apps?"
- This pattern matches the philosophy from Tesla OS (home surfaces contextual status, not icons)
  and Nothing OS (minimal, purposeful, no icon grids).
- Future SPARK editions will have different Home screens (SNP-M: tasks + agenda, SNF-85:
  today's macros + workout). Each Home screen answers the right question for its context.

## Consequences
- Home gains real value as a screen rather than being a launcher wrapper.
- Vehicle data shows on Home, removing the need to navigate to a "Vehicle" app for basic status.
- Future AI integration makes Home smarter: "Today's ride forecast: 4 hours. Fuel will last.
  Your protein from this morning: 42g — below target."
