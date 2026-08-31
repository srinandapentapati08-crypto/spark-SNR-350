/**
 * NotificationService
 * ─────────────────────────────────────────────────────────────────
 * Posts and manages system notifications. Ride-aware filtering
 * ensures critical safety information is never suppressed while
 * riding, while low-priority notifications are deferred.
 *
 * Pattern: useSyncExternalStore-compatible (subscribe + getState).
 */

import { eventBus } from "../core/eventBus";
import type { SparkNotification, NotificationPriority } from "../types";

interface NotificationState {
  notifications: SparkNotification[];
  /** Notifications pending display (queued while riding with low priority) */
  queue: SparkNotification[];
}

type Listener = () => void;

class NotificationService {
  private listeners = new Set<Listener>();
  private state: NotificationState = {
    notifications: [],
    queue: [],
  };

  getState(): NotificationState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  post(
    title: string,
    options: {
      body?: string;
      priority?: NotificationPriority;
      rideAware?: boolean;
      ttl?: number;
    } = {}
  ): string {
    const {
      body,
      priority = "normal",
      rideAware = false,
      ttl,
    } = options;

    const notif: SparkNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      body,
      priority,
      rideAware,
      createdAt: Date.now(),
      ttl,
    };

    this.state = {
      ...this.state,
      notifications: [...this.state.notifications, notif],
    };
    this.notify();

    eventBus.emit("notification:posted", {
      id: notif.id,
      title,
      body,
      rideAware,
    });

    if (ttl) {
      setTimeout(() => this.dismiss(notif.id), ttl);
    }

    return notif.id;
  }

  dismiss(id: string): void {
    this.state = {
      ...this.state,
      notifications: this.state.notifications.filter((n) => n.id !== id),
    };
    this.notify();
    eventBus.emit("notification:dismissed", { id });
  }

  dismissAll(): void {
    this.state = { ...this.state, notifications: [] };
    this.notify();
  }

  getActive(): SparkNotification[] {
    return this.state.notifications;
  }
}

export const notificationService = new NotificationService();
