# ADR-011: Vehicle Telemetry Honesty Principle

**Status:** Accepted — Build 0.3.0

## Problem

Before this ADR, `VehicleService.initialize()` called a `connectMock()` method that populated
the entire telemetry state with plausible-looking invented values (78% fuel, 286 km range, etc.).
These values were displayed on the Home screen and Vehicle app as if they were real.

This is a safety and trust problem:
- A rider might glance at "78%" and assume their fuel is fine, when no sensor data exists.
- The dashboard should never present invented numbers as real vehicle state.
- "The dashboard should always be honest." — Product Philosophy

## Decision

1. `VehicleService` initialises with every telemetry field as `null`.
2. `initialize()` is a no-op — it does NOT connect mock data.
3. Real data only arrives when a hardware bridge calls `connectBridge()` and `updateTelemetry()`.
4. Every UI component that displays vehicle data must handle `null` gracefully, showing `N/A`.
5. `connectDemo()` exists as an **explicit developer action** (a visible "Connect Demo" button).
   It is never called automatically.

## UI Contract

```typescript
// Always: if value is null → show "N/A", never invent a fallback
value={state.fuelPercent !== null ? `${state.fuelPercent}` : null}
// MetricCard renders null as "N/A"
```

## Consequences

- Riders see "N/A" for all telemetry until OBD-II integration ships (Build 0.3.0+).
- This is honest and correct. An N/A dashboard is better than a wrong dashboard.
- `RideStatusCard` shows "Awaiting Data" when connected but telemetry hasn't arrived.
- The extended `VehicleState` shape already includes all future fields:
  `gear`, `rpm`, `sideStand`, `nextServiceKm`, `vin`, `distanceSinceServiceKm`, etc.
  These are defined now so the OBD bridge can populate them without API changes.
