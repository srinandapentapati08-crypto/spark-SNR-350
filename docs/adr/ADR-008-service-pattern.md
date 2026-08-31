# ADR-008: Service Pattern — useSyncExternalStore

**Status:** Accepted

## Problem
Services hold domain state (audio, bluetooth, weather, vehicle). React components need to
subscribe to this state reactively. Services must remain pure TypeScript classes with no React
dependency (to enable testing, reuse across editions, and server-side operation).

## Decision
Every service exposes a `subscribe(listener: () => void): () => void` method and a `getState()`
method. React hooks wrap these using `useSyncExternalStore`, which is React 18's first-class
external store subscription primitive.

```ts
// Service side — pure TypeScript, no React
subscribe(listener: Listener): () => void {
  this.listeners.add(listener);
  return () => this.listeners.delete(listener);
}

// Hook side — React subscribes
const state = useSyncExternalStore(
  (l) => service.subscribe(l),
  () => service.getState()
);
```

## Why not Zustand for service state?
Zustand is correct for **OS-level navigation state** (current app, theme, boot phase) because
that state is owned by the OS shell, not by a domain service.

Domain state (audio playback, bluetooth devices, vehicle telemetry) belongs to the service that
owns the hardware interaction. Using Zustand for it would mean the store imports service singletons,
creating a tighter coupling and making services harder to test in isolation.

## Consequences
- Services are fully testable without React.
- `useSyncExternalStore` provides tearing-free concurrent mode compatibility.
- Each domain hook (`useAudio`, `useBluetooth`, etc.) is a thin, discoverable wrapper.
- Adding a new service requires: class + subscribe/getState + hook. No boilerplate beyond that.
