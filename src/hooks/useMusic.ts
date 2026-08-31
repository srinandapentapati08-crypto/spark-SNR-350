import { useSyncExternalStore } from "react";
import { musicService } from "../services/MusicService";
import type { MusicTrack } from "../services/MusicService";

export function useMusic() {
  const state = useSyncExternalStore(
    (l) => musicService.subscribe(l),
    () => musicService.getState()
  );

  return {
    state,
    play: () => musicService.play(),
    pause: () => musicService.pause(),
    toggle: () => musicService.toggle(),
    playTrack: (track: MusicTrack) => musicService.playTrack(track),
    search: (query: string) => musicService.search(query),
    seekTo: (s: number) => musicService.seekTo(s),
    clearSearch: () => musicService.clearSearch(),
  };
}
