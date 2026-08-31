/**
 * SPARK Service Registry
 * ─────────────────────────────────────────────────────────────────
 * Tracks the boot-time health of every Service. Nothing here should
 * ever throw and take down the whole boot sequence — a failed Service
 * is reported via eventBus so the BootScreen / diagnostics overlay can
 * surface it, instead of the OS silently assuming everything is healthy.
 *
 * See ADR-006 (Fault Handling).
 */

import { eventBus } from "./eventBus";

export type ServiceStatus = "pending" | "initializing" | "ready" | "failed";

export interface ServiceEntry {
  id: string;
  displayName: string;
  status: ServiceStatus;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
  durationMs?: number;
}

class ServiceRegistry {
  private readonly entries = new Map<string, ServiceEntry>();

  /**
   * Register and initialize a service.
   * Failures are caught, reported, and swallowed — one bad service
   * must never block the boot sequence or crash the OS.
   */
  async register(
    id: string,
    displayName: string,
    init: () => Promise<void>
  ): Promise<void> {
    const startedAt = Date.now();
    this.entries.set(id, { id, displayName, status: "initializing", startedAt });

    try {
      await init();
      const finishedAt = Date.now();
      this.entries.set(id, {
        id,
        displayName,
        status: "ready",
        startedAt,
        finishedAt,
        durationMs: finishedAt - startedAt,
      });
      eventBus.emit("service:ready", { serviceId: id });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      const finishedAt = Date.now();
      this.entries.set(id, {
        id,
        displayName,
        status: "failed",
        error,
        startedAt,
        finishedAt,
        durationMs: finishedAt - startedAt,
      });
      eventBus.emit("service:failed", { serviceId: id, error });
      // Deliberately swallowed: one bad service must not block boot.
      console.error(`[SPARK ServiceRegistry] "${id}" failed to initialize:`, err);
    }
  }

  getStatus(id: string): ServiceStatus | undefined {
    return this.entries.get(id)?.status;
  }

  getAll(): ServiceEntry[] {
    return [...this.entries.values()];
  }

  hasFailures(): boolean {
    return this.getAll().some((e) => e.status === "failed");
  }

  getFailures(): ServiceEntry[] {
    return this.getAll().filter((e) => e.status === "failed");
  }

  /**
   * True when every service in `ids` is either ready or failed (not still
   * pending/initializing). Unlike isBootComplete(), this is scoped —
   * so callers can gate on just the blocking set (e.g. auth + settings)
   * without accidentally waiting on fire-and-forget background services
   * like Weather/Music that are registered later and may never resolve
   * quickly on a bad connection. See ADR-013.
   */
  areComplete(ids: string[]): boolean {
    return ids.every((id) => {
      const status = this.entries.get(id)?.status;
      return status === "ready" || status === "failed";
    });
  }

  /** True when all registered services are either ready or failed (not still initializing) */
  isBootComplete(): boolean {
    const all = this.getAll();
    if (all.length === 0) return false;
    return all.every((e) => e.status === "ready" || e.status === "failed");
  }
}

export const serviceRegistry = new ServiceRegistry();
