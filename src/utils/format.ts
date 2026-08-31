/**
 * Format utilities
 * Shared across components — no component should inline these.
 */

/** Format seconds as M:SS */
export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Format a distance in km, rounding to 1 decimal */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${Math.round(km * 10) / 10} km`;
}

/** Format a voltage with 1 decimal place */
export function formatVoltage(v: number): string {
  return `${v.toFixed(1)} V`;
}

/** Safely display a nullable number as "N/A" */
export function displayValue(
  value: number | string | null | undefined,
  unit?: string
): string {
  if (value === null || value === undefined) return "N/A";
  return unit ? `${value} ${unit}` : String(value);
}

/** Humanise a past ISO timestamp relative to now */
export function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(ms / 60_000);
  const hours   = Math.floor(ms / 3_600_000);
  const days    = Math.floor(ms / 86_400_000);
  if (days === 0 && hours === 0 && minutes < 2) return "Just now";
  if (days === 0 && hours === 0) return `${minutes}m ago`;
  if (days === 0) return `${hours}h ago`;
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}
