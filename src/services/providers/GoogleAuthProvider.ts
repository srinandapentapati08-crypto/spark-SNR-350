/**
 * GoogleAuthProvider
 * ─────────────────────────────────────────────────────────────────
 * Implements AuthProvider using Google Identity Services (GIS).
 *
 * WHY GIS instead of manual PKCE:
 * Google's token endpoint requires client_secret for "Web application"
 * OAuth clients, even when PKCE parameters are present. This is a
 * Google server-side policy for confidential clients.
 *
 * GIS (accounts.google.com/gsi/client) is Google's official library
 * for browser-side authentication. It uses the implicit/token flow
 * internally, requires ONLY the client_id, and never needs client_secret.
 *
 * Flow:
 *   1. Load GIS script (accounts.google.com/gsi/client)
 *   2. Initialize with client_id and callback
 *   3. User clicks sign-in → Google popup
 *   4. GIS calls back with id_token (JWT) containing user profile
 *   5. Decode the JWT payload (no secret needed — it's signed by Google)
 *   6. Store user profile in localStorage for session persistence
 *
 * No server required. No client_secret. No PKCE exchange.
 * This is the correct flow for browser-only applications.
 *
 * Scopes: openid, profile, email
 */

import type { AuthProvider, AuthState, AuthUser } from "./AuthProvider";
import type { StorageAdapter } from "../../platform/types";
import { platform } from "../../platform";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string ?? "";

// Keys are relative to platform.storage, which namespaces them itself
// (e.g. "spark:auth:user" on the browser adapter). See ADR-013 — auth
// used to write localStorage directly, bypassing the Platform layer
// entirely, which meant StorageAdapter.clear() (factory reset) never
// actually signed the user out.
const STORAGE_KEYS = {
  user:      "auth:user",
  idToken:   "auth:id_token",
  expiresAt: "auth:expires_at",
};

// ─── GIS type declarations ───────────────────────────────────────

declare global {
  interface Window {
    google: {
      accounts: {
        id: {
          initialize(config: {
            client_id: string;
            callback: (response: { credential: string; select_by: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }): void;
          prompt(callback?: (notification: {
            isNotDisplayed(): boolean;
            isSkippedMoment(): boolean;
            isDismissedMoment(): boolean;
            getNotDisplayedReason(): string;
            getSkippedReason(): string;
            getDismissedReason(): string;
          }) => void): void;
          renderButton(element: HTMLElement, options: {
            type?: "standard" | "icon";
            theme?: "outline" | "filled_blue" | "filled_black";
            size?: "large" | "medium" | "small";
            text?: "signin_with" | "signup_with" | "continue_with" | "signin";
            shape?: "rectangular" | "pill" | "circle" | "square";
            logo_alignment?: "left" | "center";
            width?: number;
          }): void;
          revoke(hint: string, callback: () => void): void;
          disableAutoSelect(): void;
        };
      };
    };
  }
}

// ─── JWT payload decoder (no verification needed — Google signs it) ──

interface GoogleJwtPayload {
  sub: string;
  name: string;
  given_name?: string;
  email?: string;
  picture?: string;
  exp: number;
  iat: number;
}

function decodeJwtPayload(token: string): GoogleJwtPayload {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid JWT format");
  const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const padded = payload + "=".repeat((4 - payload.length % 4) % 4);
  return JSON.parse(atob(padded)) as GoogleJwtPayload;
}

// ─── Script loader ───────────────────────────────────────────────

let gisLoaded = false;
const GIS_SCRIPT_ID = "spark-gis";

function loadGIS(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (gisLoaded || window.google?.accounts?.id) {
      gisLoaded = true;
      resolve();
      return;
    }

    if (document.getElementById(GIS_SCRIPT_ID)) {
      // Script already injected — wait for load
      const check = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(check);
          gisLoaded = true;
          resolve();
        }
      }, 100);
      setTimeout(() => { clearInterval(check); reject(new Error("GIS load timeout")); }, 8000);
      return;
    }

    const script = document.createElement("script");
    script.id = GIS_SCRIPT_ID;
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => { gisLoaded = true; resolve(); };
    script.onerror = () => reject(new Error("Failed to load Google Identity Services"));
    document.head.appendChild(script);

    setTimeout(() => reject(new Error("GIS load timeout")), 8000);
  });
}

// ─── Provider ────────────────────────────────────────────────────

export class GoogleAuthProvider implements AuthProvider {
  readonly name = "Google";

  private listeners = new Set<() => void>();
  private state: AuthState = { status: "unauthenticated", user: null, error: null };
  private initialized = false;

  // In-memory cache of the ID token so getIdToken() can stay synchronous
  // even though the backing StorageAdapter is async. Populated by
  // restoreSession() and handleCredential().
  private idTokenCache: string | null = null;

  private readonly storage: StorageAdapter;

  constructor(storage: StorageAdapter = platform.storage) {
    this.storage = storage;
  }

  getState(): AuthState { return this.state; }

  getIdToken(): string | null {
    return this.idTokenCache;
  }

  onStateChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void { this.listeners.forEach((cb) => cb()); }

  private setState(patch: Partial<AuthState>): void {
    this.state = { ...this.state, ...patch };
    this.notify();
  }

  private async handleCredential(credential: string): Promise<void> {
    try {
      const payload = decodeJwtPayload(credential);

      const user: AuthUser = {
        id:          payload.sub,
        name:        payload.name,
        displayName: payload.given_name ?? payload.name.split(" ")[0],
        email:       payload.email ?? null,
        avatarUrl:   payload.picture ?? null,
        provider:    "google",
      };

      const expiresAtMs = payload.exp * 1000; // JWT exp is seconds → ms

      // Persist through the Platform storage adapter (not localStorage
      // directly) so factory reset / StorageAdapter.clear() actually
      // signs the user out. See ADR-013.
      await Promise.all([
        this.storage.set(STORAGE_KEYS.user, user),
        this.storage.set(STORAGE_KEYS.idToken, credential),
        this.storage.set(STORAGE_KEYS.expiresAt, expiresAtMs),
      ]);

      this.idTokenCache = credential;
      this.setState({ status: "authenticated", user, error: null });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to decode sign-in token";
      this.setState({ status: "unauthenticated", error: msg });
    }
  }

  private async initGIS(): Promise<void> {
    if (this.initialized) return;
    await loadGIS();

    window.google.accounts.id.initialize({
      client_id:            CLIENT_ID,
      callback:             (r) => { void this.handleCredential(r.credential); },
      auto_select:          false,
      cancel_on_tap_outside: true,
    });

    this.initialized = true;
  }

  async restoreSession(): Promise<void> {
    if (!CLIENT_ID) {
      this.setState({ status: "unauthenticated", user: null, error: null });
      return;
    }

    // Try restoring from the Platform storage adapter (see ADR-013).
    const [storedUser, expiresAt, storedIdToken] = await Promise.all([
      this.storage.get<AuthUser>(STORAGE_KEYS.user),
      this.storage.get<number>(STORAGE_KEYS.expiresAt),
      this.storage.get<string>(STORAGE_KEYS.idToken),
    ]);

    if (storedUser && expiresAt && Date.now() < expiresAt) {
      this.idTokenCache = storedIdToken;
      this.setState({ status: "authenticated", user: storedUser, error: null });
      return;
    }
    if (storedUser || expiresAt || storedIdToken) {
      // Partial/expired session data — clean it up.
      await this.clearStorage();
    }

    // No persisted session — try GIS One Tap silently
    try {
      await this.initGIS();
      // One Tap prompt — resolves silently if user has a valid session with Google
      // If it doesn't fire within a few seconds, stay unauthenticated
      window.google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          this.setState({ status: "unauthenticated", user: null, error: null });
        }
      });
    } catch {
      this.setState({ status: "unauthenticated", user: null, error: null });
    }
  }

  async signIn(): Promise<void> {
    if (!CLIENT_ID) {
      throw new Error("VITE_GOOGLE_CLIENT_ID not set in .env");
    }

    this.setState({ status: "authenticating", error: null });

    try {
      await this.initGIS();

      // Render the official Google Sign-In button in a temporary container,
      // then programmatically trigger it — gives us the full consent popup
      // without a visible button on screen.
      const container = document.createElement("div");
      container.style.cssText = "position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.6);";

      const inner = document.createElement("div");
      inner.style.cssText = "background:#fff;border-radius:12px;padding:24px;display:flex;flex-direction:column;align-items:center;gap:16px;";

      const title = document.createElement("p");
      title.textContent = "Sign in to SPARK";
      title.style.cssText = "font-family:sans-serif;font-size:16px;font-weight:600;color:#1a1a2e;margin:0;";

      const buttonEl = document.createElement("div");
      inner.appendChild(title);
      inner.appendChild(buttonEl);

      const cancel = document.createElement("button");
      cancel.textContent = "Cancel";
      cancel.style.cssText = "font-family:sans-serif;font-size:13px;color:#666;background:none;border:none;cursor:pointer;margin-top:8px;";
      cancel.onclick = () => {
        document.body.removeChild(container);
        this.setState({ status: "unauthenticated", error: null });
      };
      inner.appendChild(cancel);
      container.appendChild(inner);
      document.body.appendChild(container);

      window.google.accounts.id.renderButton(buttonEl, {
        type:  "standard",
        theme: "filled_blue",
        size:  "large",
        text:  "signin_with",
        shape: "pill",
        width: 240,
      });

      // Override the GIS callback to also clean up the overlay
      const originalCallback = (r: { credential: string }) => {
        document.body.removeChild(container);
        void this.handleCredential(r.credential);
      };

      window.google.accounts.id.initialize({
        client_id:             CLIENT_ID,
        callback:              originalCallback,
        auto_select:           false,
        cancel_on_tap_outside: true,
      });

      window.google.accounts.id.renderButton(buttonEl, {
        type:  "standard",
        theme: "filled_blue",
        size:  "large",
        text:  "signin_with",
        shape: "pill",
        width: 240,
      });

    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign-in failed";
      this.setState({ status: "unauthenticated", error: msg });
    }
  }

  async signOut(): Promise<void> {
    const email = this.state.user?.email;
    if (email && window.google?.accounts?.id) {
      window.google.accounts.id.revoke(email, () => {/* non-critical */});
      window.google.accounts.id.disableAutoSelect();
    }
    await this.clearStorage();
    this.idTokenCache = null;
    this.setState({ status: "unauthenticated", user: null, error: null });
  }

  private async clearStorage(): Promise<void> {
    await Promise.all(Object.values(STORAGE_KEYS).map((k) => this.storage.remove(k)));
  }
}
