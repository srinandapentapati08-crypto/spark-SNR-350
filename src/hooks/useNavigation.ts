import { useSyncExternalStore } from "react";
import { navigationService } from "../services/NavigationService";
import type { Destination } from "../services/NavigationService";

export function useNavigation() {
  const state = useSyncExternalStore(
    (l) => navigationService.subscribe(l),
    () => navigationService.getState()
  );

  return {
    state,
    initMap: (el: HTMLElement) => navigationService.initMap(el),
    search: (query: string) => navigationService.search(query),
    navigateTo: (dest: Destination) => navigationService.navigateTo(dest),
    cancelRoute: () => navigationService.cancelRoute(),
  };
}
