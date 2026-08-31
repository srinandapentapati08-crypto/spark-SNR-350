/**
 * AuthProvider Interface
 * ─────────────────────────────────────────────────────────────────
 * Contract for all authentication backends.
 *
 * Current providers:
 *   MockAuthProvider   — dev/local, no network
 *   GoogleAuthProvider — future: Google OAuth 2.0 PKCE (no billing,
 *                        only needs OAuth Client ID from Google Cloud
 *                        Console free tier)
 *
 * Google OAuth note: creating an OAuth 2.0 Client ID in Google Cloud
 * Console does NOT require billing to be enabled. It is genuinely free.
 * You need: project → APIs & Services → Credentials → OAuth 2.0 Client ID
 * (type: Web application, authorized origin: http://localhost:5173)
 */

export interface AuthUser {
  id: string;
  name: string;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  provider: "mock" | "google" | "apple";
}

export type AuthStatus = "unauthenticated" | "authenticating" | "authenticated" | "error";

export interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  error: string | null;
}

export interface AuthProvider {
  readonly name: string;

  getState(): AuthState;

  /** Subscribe to auth state changes. Returns unsubscribe fn. */
  onStateChange(cb: () => void): () => void;

  /** Initiate sign-in flow */
  signIn(): Promise<void>;

  /** Sign out */
  signOut(): Promise<void>;

  /** Restore session from storage if available */
  restoreSession(): Promise<void>;

  /**
   * Returns the current session token (ID token / access token, provider-
   * specific) from in-memory cache, or null if not signed in. Synchronous
   * by design — callers (e.g. API request builders) shouldn't need to
   * await storage on every call. Populated by restoreSession()/signIn().
   */
  getIdToken?(): string | null;
}
