# ADR-004: Event Bus for broadcasts only, not request/response

**Status:** Accepted

## Problem
Apps need to react to state changes (theme, notifications, hardware status) without being directly
coupled to whichever App or Service produced the change.

## Alternatives
- Route everything through the event bus, including data reads — rejected. Forces async
  request/response patterns (correlation IDs, timeouts) onto what should be direct function calls,
  and was the design in the first draft of this spec.
- No event bus, direct imports between Apps — rejected, recreates tight coupling explicitly
  disallowed by the engineering principles.

## Decision
Two distinct communication paths:
- **Services** (`services/`): direct, awaitable command/query calls. "Get current setting",
  "post a notification."
- **Event Bus** (`core/eventBus.ts`): one-way broadcasts only. "Theme changed", "app crashed",
  "service failed." No listener ever returns a value to the emitter.

## Reason
Matches the actual shape of each interaction. Reads/writes are naturally request/response;
state-change notifications are naturally fire-and-forget with many potential listeners.

## Consequences
Developers must choose the right mechanism per interaction. Documented directly in
`eventBus.ts` and `settingsService.ts` to keep the distinction visible at the call site.
