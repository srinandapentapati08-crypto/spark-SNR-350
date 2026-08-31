# ADR-002: Zustand for state management

**Status:** Accepted

## Problem
Need shared state (current app, theme, brightness) accessible across Core and Apps without prop drilling.

## Alternatives
- Redux — more ceremony than this project's state shape justifies.
- React Context — fine for small state, but re-render behavior is harder to control at OS scale.
- Zustand — minimal API, no boilerplate, selector-based subscriptions avoid unnecessary re-renders.

## Decision
Zustand, one store (`osStore`), scoped ONLY to what the current build phase needs.

## Reason
Simplicity, and explicit resistance to defining state slices (Bluetooth, GPS, Media, Vehicle) before
the service that owns them actually exists — each build phase adds its own slice when it lands.

## Consequences
Multiple stores may be introduced later if `osStore` grows unwieldy; not a concern at 0.1.0 scale.
