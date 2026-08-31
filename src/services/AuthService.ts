/**
 * AuthService
 * ─────────────────────────────────────────────────────────────────
 * Manages authentication state via a swappable AuthProvider.
 * Syncs the signed-in user into osStore for greetings / personalization.
 */

import { useOsStore } from "../core/osStore";
import type { AuthProvider, AuthState } from "./providers/AuthProvider";
import { GoogleAuthProvider } from "./providers/GoogleAuthProvider";
import { MockAuthProvider } from "./providers/MockAuthProvider";

type Listener = () => void;

class AuthService {
  private listeners = new Set<Listener>();
  private provider: AuthProvider;

  constructor() {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
    this.provider = clientId ? new GoogleAuthProvider() : new MockAuthProvider();
  }

  getState(): AuthState {
    return this.provider.getState();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    const unsub = this.provider.onStateChange(() => this.notify());
    return () => {
      this.listeners.delete(listener);
      unsub();
    };
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  private syncUserToStore(): void {
    const { user } = this.provider.getState();
    if (user) {
      useOsStore.getState().updateUser({
        id: user.id,
        name: user.name,
        displayName: user.displayName,
        units: "metric",
      });
    }
  }

  async initialize(): Promise<void> {
    // Register the state-change listener BEFORE restoreSession so that
    // when restoreSession sets state (e.g. from a redirect code), the
    // listener fires and updates the osStore immediately.
    this.provider.onStateChange(() => {
      this.syncUserToStore();
    });

    // Now restore — this may set state synchronously (stored session)
    // or asynchronously (code exchange from redirect)
    await this.provider.restoreSession();

    // Sync whatever state ended up after restoreSession
    this.syncUserToStore();
  }

  signIn(): Promise<void> {
    return this.provider.signIn();
  }

  signOut(): Promise<void> {
    return this.provider.signOut();
  }

  isAuthenticated(): boolean {
    return this.provider.getState().status === "authenticated";
  }

  /**
   * Returns the current session token (ID token, in Google's case),
   * sourced from the active provider's in-memory cache — never reads
   * localStorage directly. Previously this read a "spark:auth:access_token"
   * key that no provider ever wrote, so it always returned null. See
   * ADR-013.
   */
  getIdToken(): string | null {
    return this.provider.getIdToken?.() ?? null;
  }
}

export const authService = new AuthService();
