# ADR-007: Context Engine Foundation

**Status:** Accepted (foundation defined, full implementation Build 0.5.0+)

## Problem
SPARK's product philosophy is "one intelligence, different contexts." The dashboard must eventually
answer fitness queries, recall personal calendar items, and respond with full knowledge of the
user — while only displaying a motorcycle dashboard UI. This requires a context layer that is
independent of which edition is running.

## Decision
1. **SparkContext type** defined in `src/types/spark.ts`: `riding | parked | personal | fitness | ambient`.
   The OS store holds `context: SparkContext` and exposes `setContext()`.

2. **VoiceService** defined with a full interface contract today, stub implementation now.
   All consumers (hooks, apps) are built against the interface — not a concrete backend.
   The AI layer plugs in at Build 0.5.0+ by replacing `mockProcess()` only.

3. **ContextualQuery** interface carries `context + edition + timestamp`. This is the
   payload sent to the AI backend. It ensures cross-edition queries ("how much protein today?")
   work because the query carries which edition's knowledge base to consult.

4. **useVoice hook** injects active context automatically — callers don't manually pass context.

## Consequences
Apps built against `useVoice()` today will automatically benefit from the real AI backend
when it arrives. No refactoring of call sites needed. The only change at Build 0.5.0 is
replacing `VoiceService.mockProcess()` with a real API call.
