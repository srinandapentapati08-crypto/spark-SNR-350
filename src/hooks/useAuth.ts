import { useSyncExternalStore } from "react";
import { authService } from "../services/AuthService";

export function useAuth() {
  const state = useSyncExternalStore(
    (l) => authService.subscribe(l),
    () => authService.getState()
  );

  return {
    state,
    signIn: () => authService.signIn(),
    signOut: () => authService.signOut(),
    isAuthenticated: authService.isAuthenticated(),
  };
}
