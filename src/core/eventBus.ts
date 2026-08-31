/**
 * SPARK Event Bus
 * ─────────────────────────────────────────────────────────────────
 * For BROADCASTS only: "something happened, react if you care."
 * No request/response, no correlation IDs, no reply().
 *
 * If you need an answer back (read a setting, fetch current state),
 * that is a Service call — see services/. Do not bolt request/response
 * onto this bus. See ADR-004.
 *
 * All events are also logged to a ring buffer. In kiosk mode there is
 * no devtools console to inspect after a crash — this ring buffer is
 * the only diagnostic trail. See ADR-006.
 */

import type { SparkContext } from "../types";

// ─── Event Map ──────────────────────────────────────────────────
// Extend this as new editions / capabilities are added.
// Every event must be a past-tense broadcast ("x happened").

export type SparkEventMap = {
  // OS lifecycle
  "os:boot-phase-changed": { phase: "services" | "welcome" | "ready" };
  "os:context-changed": { prev: SparkContext; next: SparkContext };

  // Theme
  "theme:changed": { theme: "indoor" | "vehicle" };

  // App lifecycle
  "app:launched": { appId: string };
  "app:closed": { appId: string };
  "app:crashed": { appId: string; error: string };

  // Notifications
  "notification:posted": { id: string; title: string; body?: string; rideAware: boolean };
  "notification:dismissed": { id: string };

  // Settings
  "settings:updated": { key: string; value: unknown };

  // Services
  "service:ready": { serviceId: string };
  "service:failed": { serviceId: string; error: string };

  // Power / hardware
  "power:state-changed": { state: "on" | "shutting-down" | "suspended" };
  "network:state-changed": { state: "connected" | "disconnected" | "connecting"; ssid: string | null };

  // Audio / Bluetooth
  "audio:connected": { deviceName: string };
  "audio:disconnected": void;
  "audio:playback-changed": { playing: boolean };
  "audio:track-changed": { song: string | null; artist: string | null; album: string | null };

  // Bluetooth
  "bluetooth:state-changed": { enabled: boolean };
  "bluetooth:device-connected": { name: string; address: string };
  "bluetooth:device-disconnected": { name: string };

  // Navigation
  "navigation:route-started": { destination: string };
  "navigation:route-ended": void;
  "navigation:arrived": { destination: string };

  // Weather
  "weather:updated": { temperature: number; condition: string; location: string };

  // Vehicle
  "vehicle:connected": { model: string };
  "vehicle:disconnected": void;
  "vehicle:data-updated": { key: string; value: unknown };

  // Voice / AI (architecture defined now, implementation Build 0.5.0+)
  "voice:listening-started": void;
  "voice:listening-ended": void;
  "voice:intent-recognized": { domain: string; action: string; confidence: number };
  "voice:response-ready": { text: string };
};

export type SparkEventName = keyof SparkEventMap;
type Listener<K extends SparkEventName> = (payload: SparkEventMap[K]) => void;

// ─── Ring Buffer ─────────────────────────────────────────────────

interface LogEntry {
  event: SparkEventName;
  payload: unknown;
  at: number;
}

const RING_BUFFER_SIZE = 300;

// ─── EventBus Class ─────────────────────────────────────────────

class EventBus {
  private readonly listeners = new Map<SparkEventName, Set<Listener<SparkEventName>>>();
  private readonly ringBuffer: LogEntry[] = [];

  on<K extends SparkEventName>(event: K, listener: Listener<K>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener as Listener<SparkEventName>);
    return () => this.off(event, listener);
  }

  off<K extends SparkEventName>(event: K, listener: Listener<K>): void {
    this.listeners.get(event)?.delete(listener as Listener<SparkEventName>);
  }

  emit<K extends SparkEventName>(
    event: K,
    ...[payload]: SparkEventMap[K] extends void ? [] : [SparkEventMap[K]]
  ): void {
    this.log(event, payload);
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;

    // Isolate listener failures — one bad subscriber must not break the bus
    // or the emitter. This is the fault-containment principle from ADR-006.
    for (const listener of set) {
      try {
        (listener as (p: unknown) => void)(payload);
      } catch (err) {
        console.error(`[SPARK EventBus] listener for "${event}" threw:`, err);
      }
    }
  }

  private log(event: SparkEventName, payload: unknown): void {
    this.ringBuffer.push({ event, payload, at: Date.now() });
    if (this.ringBuffer.length > RING_BUFFER_SIZE) {
      this.ringBuffer.shift();
    }
  }

  /** Diagnostic dump — available without devtools */
  getRecentEvents(): ReadonlyArray<LogEntry> {
    return [...this.ringBuffer];
  }

  /** Get last N events for a specific event name */
  getEventsOf<K extends SparkEventName>(event: K, limit = 10): LogEntry[] {
    return this.ringBuffer
      .filter((e) => e.event === event)
      .slice(-limit);
  }
}

export const eventBus = new EventBus();
