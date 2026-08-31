/**
 * MockAuthProvider
 * ─────────────────────────────────────────────────────────────────
 * Stub authentication for local development.
 * Pre-populates the "Nandu" user so all personalized UI works
 * without any real credentials.
 *
 * Swap for GoogleAuthProvider when you have an OAuth Client ID.
 * The GoogleAuthProvider will implement the same AuthProvider interface.
 * Zero changes needed in AuthService or any UI component.
 */

import type { AuthProvider, AuthState, AuthUser } from "./AuthProvider";

const MOCK_USER: AuthUser = {
  id: "nandu",
  name: "Nandu",
  displayName: "Nandu",
  email: null,
  avatarUrl: null,
  provider: "mock",
};

export class MockAuthProvider implements AuthProvider {
  readonly name = "Mock";

  private listeners = new Set<() => void>();
  private state: AuthState = {
    status: "authenticated", // Pre-authenticated for dev convenience
    user: MOCK_USER,
    error: null,
  };

  getState(): AuthState {
    return this.state;
  }

  onStateChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  async signIn(): Promise<void> {
    this.state = { status: "authenticated", user: MOCK_USER, error: null };
    this.notify();
  }

  async signOut(): Promise<void> {
    this.state = { status: "unauthenticated", user: null, error: null };
    this.notify();
  }

  async restoreSession(): Promise<void> {
    // Always authenticated in mock mode
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb());
  }
}
