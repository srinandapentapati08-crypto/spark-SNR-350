import { useSyncExternalStore } from "react";
import { voiceService } from "../services/VoiceService";
import { useOsStore } from "../core/osStore";

export function useVoice() {
  const context = useOsStore((s) => s.context);

  const state = useSyncExternalStore(
    (listener) => voiceService.subscribe(listener),
    () => voiceService.getState()
  );

  return {
    state,
    startListening: () => voiceService.startListening(),
    stopListening: () => voiceService.stopListening(),
    query: (text: string) => voiceService.processQuery(text, context),
  };
}
