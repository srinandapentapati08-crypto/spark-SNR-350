/**
 * LifecycleBoundary — Per-App Crash Containment
 * ─────────────────────────────────────────────────────────────────
 * Every mounted App is wrapped in this React error boundary.
 * If an App throws during render or a lifecycle method, this catches
 * it and renders a minimal fallback — the rest of the OS (StatusBar,
 * Dock, other Apps) keeps working.
 *
 * In kiosk mode there is no keyboard and no devtools to recover from
 * a fully dead UI. This is non-negotiable. See ADR-006.
 */

import { Component, type ReactNode } from "react";
import { eventBus } from "./eventBus";

interface Props {
  appId: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string | null;
}

export class LifecycleBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorMessage: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error): void {
    eventBus.emit("app:crashed", {
      appId: this.props.appId,
      error: error.message,
    });
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-4 px-8 text-center">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-2xl"
            style={{
              background: "rgba(255, 93, 93, 0.12)",
              border: "1px solid rgba(255, 93, 93, 0.3)",
            }}
          >
            <span style={{ fontSize: 28 }}>⚠</span>
          </div>

          <div className="space-y-2">
            <p
              className="text-lg font-semibold"
              style={{
                color: "var(--spark-text-primary)",
                fontFamily: "var(--spark-font-display)",
              }}
            >
              {this.props.appId} stopped responding
            </p>

            <p
              className="text-sm"
              style={{ color: "var(--spark-text-secondary)" }}
            >
              The rest of SPARK is unaffected.
              <br />
              Return to Home to continue.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
