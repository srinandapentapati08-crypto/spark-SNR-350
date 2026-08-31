# ADR-013: Route auth through the storage adapter; make boot-ready a signal, not a timer

**Status:** Accepted

## Problem

Two places in the current implementation quietly violate rules established by earlier ADRs.

**1. Auth bypasses the Platform storage abstraction (violates ADR-003).**

`GoogleAuthProvider.handleCredential()` and `AuthService.getAccessToken()` read and write
`localStorage` directly:

```ts
// GoogleAuthProvider.ts
localStorage.setItem(STORAGE_KEYS.user,      JSON.stringify(user));
localStorage.setItem(STORAGE_KEYS.idToken,   credential);
localStorage.setItem(STORAGE_KEYS.expiresAt, (payload.exp * 1000).toString());

// AuthService.ts
getAccessToken(): string | null {
  return localStorage.getItem("spark:auth:access_token");
}
```

ADR-003 established the Platform layer specifically so that no Service reaches past
`platform.storage` into a concrete browser/OS API. Auth is the one Service that doesn't
follow that rule today.

This isn't just a style violation — it breaks a real feature. `StorageAdapter.clear()`
exists to wipe all SPARK-namespaced keys for factory reset. Because the auth session lives
outside that namespace, **factory reset does not sign the user out.** On the Pi target,
`platform.storage` is meant to route to filesystem-backed storage rather than a browser
API that may not even carry the same persistence guarantees in a kiosk/cage environment —
auth state silently continues depending on `localStorage` being present and durable there,
which was never verified.

**2. `bootPhase: "ready"` is a fixed timer, not a completion signal.**

```ts
// bootManager.ts
setTimeout(() => {
  useOsStore.getState().setBootPhase("ready");
}, 1400);
```

Every earlier boot phase in this file is gated on real state (`serviceRegistry.register`
awaited, `service:failed`/`service:ready` emitted). The final transition to `"ready"` is not —
it fires 1400ms after the welcome screen regardless of whether blocking services actually
finished. On a cold Pi 5 boot (cold SD card, cold Chromium cache) this can flip to `"ready"`
before the shell is genuinely interactive; on a warm boot it wastes up to 1400ms doing
nothing. Either way, `"ready"` stops meaning what the type comment says it means:
*"the app shell is fully interactive."*

## Decision

**1. Auth state moves behind `platform.storage`.**

- `GoogleAuthProvider` and `MockAuthProvider` accept a `StorageAdapter` (via constructor or
  DI through `AuthService`) instead of importing `localStorage` directly.
- `STORAGE_KEYS` values become normal namespaced keys (`spark:auth:user`, etc.) written
  through `storage.set()` / read through `storage.get()`.
- `AuthService.getAccessToken()` reads through the same adapter.
- `StorageAdapter.clear()` — already called by factory reset — now actually clears the
  session, with no auth-specific special-casing required.
- As a side effect, this also gives us one place to audit for the next service that's
  tempted to reach for `localStorage`/`window` directly instead of `platform.*`.

**2. `"ready"` becomes conditional on `serviceRegistry`, with the timer as a floor, not a gate.**

```ts
const MIN_BOOT_ANIMATION_MS = 1400;

const bootStart = Date.now();
setBootPhase("welcome");

// Phase 4 network services kick off here, unchanged (never block ready).

const waitForBlockingServices = () =>
  new Promise<void>((resolve) => {
    const check = () => {
      if (serviceRegistry.isBootComplete()) return resolve();
      setTimeout(check, 50);
    };
    check();
  });

await waitForBlockingServices();
const elapsed = Date.now() - bootStart;
const remaining = Math.max(0, MIN_BOOT_ANIMATION_MS - elapsed);
setTimeout(() => useOsStore.getState().setBootPhase("ready"), remaining);
```

`isBootComplete()` already exists on `ServiceRegistry` and already treats `"failed"` as
complete (per ADR-006, a failed service must not block boot) — so this doesn't change
fault-tolerance behavior, it only changes *when* we're honest about being ready. The
1400ms floor is kept so the boot animation never feels rushed on a fast warm boot.

## Consequences

- Factory reset now actually signs the user out; this is a behavior change that should be
  called out in release notes for anyone who's relied on the current (buggy) persistence.
- Auth provider constructors take a `StorageAdapter` param — small, mechanical change to
  `AuthService`'s instantiation of `GoogleAuthProvider`/`MockAuthProvider`.
- Boot-to-ready timing becomes variable rather than fixed at 1400ms, which is the correct
  tradeoff: a slow cold boot should show the boot screen longer rather than dropping into
  a shell where blocking services haven't finished.
- `platform.storage` durability on the real Pi target (cage/Chromium kiosk, not yet
  implemented per ADR-003's TODO) needs to be validated before this ships — if the Pi
  adapter falls back to `localStorage` under the hood anyway, this ADR's storage fix is
  necessary but not sufficient; the underlying persistence layer still needs confirming.
