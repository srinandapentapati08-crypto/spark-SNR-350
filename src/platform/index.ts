/**
 * Platform entry point — single seam for hardware target selection.
 * ─────────────────────────────────────────────────────────────────
 * VITE_TARGET=browser (default) → browserPlatform  (localStorage,
 *   navigator.geolocation, navigator.onLine, window.beforeunload)
 *
 * VITE_TARGET=pi                → piPlatform       (Pi-specific adapters
 *   for Power, GPS; browser stubs for Storage, Display, Network)
 *
 * Everything in services/, apps/, shells/ imports `platform` from
 * here and NOTHING ELSE from this directory. The swap is invisible
 * to every consumer — they depend only on PlatformCapabilities.
 *
 * Tree-shaking:
 *   Both modules are statically imported. Vite tree-shakes the
 *   unused *exports* from each module, but cannot eliminate an
 *   entire module when both are imported. Pi-specific classes
 *   (LinuxGpsAdapter etc.) therefore must have no module-level
 *   side effects so they are dropped by the minifier when unreferenced.
 *   The piPlatform export is never referenced in a browser build
 *   because the ternary is statically resolved to browserPlatform.
 */

import { browserPlatform } from "./browserAdapter";
import { piPlatform }      from "./piAdapter";
import type { PlatformCapabilities } from "./types";

export const platform: PlatformCapabilities =
  (import.meta.env.VITE_TARGET as string) === "pi"
    ? piPlatform
    : browserPlatform;

export type { PlatformCapabilities } from "./types";
export type {
  StorageAdapter,
  PowerAdapter,
  DisplayAdapter,
  NetworkAdapter,
  GpsAdapter,
  GpsCoordinates,
  NetworkState,
  PowerState,
} from "./types";
