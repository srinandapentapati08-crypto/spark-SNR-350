# ADR-003: Explicit Platform (HAL) layer

**Status:** Accepted

## Problem
SPARK must eventually run on multiple physical targets (Pi-based vehicle shell, desktop, tablet,
mobile). Software must not assume Raspberry Pi specifics.

## Alternatives
- No abstraction, apps/services call hardware directly — fastest short-term, but locks the whole
  codebase to Raspberry Pi and makes multi-shell support a rewrite rather than an extension.
- Full plugin/driver architecture — too much upfront complexity for a 0.1.0 with zero hardware
  integration in scope.

## Decision
A thin `platform/` layer defining TypeScript interfaces (StorageAdapter, PowerAdapter,
DisplayAdapter, ...). Services and Apps depend only on these interfaces via `platform/index.ts`.
A `browserAdapter.ts` implementation is used for dev; a `piAdapter.ts` will be added when real
hardware integration begins (Build 0.3.0+).

## Reason
Keeps the "software depends on abstractions, not hardware" principle enforceable rather than aspirational.

## Consequences
Every new hardware capability requires an interface addition here before Services can consume it.
Slightly more upfront ceremony per capability; pays for itself the moment a second shell exists.
