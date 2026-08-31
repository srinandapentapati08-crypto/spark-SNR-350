import { useState, useRef, useEffect, useCallback } from "react";
import { SparkIcon } from "../../components/icons/SparkIcons";
import { SearchBar } from "../../components/inputs/SearchBar";
import { RecentDestinations } from "./RecentDestinations";
import { useNavigation } from "../../hooks/useNavigation";
import type { Destination } from "../../services/NavigationService";

export function MapsApp() {
  const { state, initMap, search, navigateTo, cancelRoute } = useNavigation();
  const mapRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Destination[]>([]);
  const [searching, setSearching] = useState(false);

  // Re-initialize map each time the component mounts (handles tab switching)
  useEffect(() => {
    if (!mapRef.current) return;

    // Always attempt initMap on mount — provider resets any previous failed state
    initMap(mapRef.current).catch((err) => {
      console.error("[MapsApp] initMap failed:", err);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = useCallback(async (q: string) => {
    if (!q.trim()) return;
    setSearching(true);
    setSearchResults([]);
    try {
      const results = await search(q);
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    }
    setSearching(false);
  }, [search]);

  const handleNavigate = (dest: Destination) => {
    setSearchResults([]);
    setQuery("");
    navigateTo(dest);
  };

  const handleRecenter = () => {
    if (!state.currentCoords) return;
    // Trigger GPS marker pan — navigate service handles this
    navigateTo({
      id: "current",
      name: "Current Location",
      address: "",
      latitude: state.currentCoords.lat,
      longitude: state.currentCoords.lng,
      lastVisited: null,
      visitCount: 0,
    });
  };

  const showResults = searchResults.length > 0 || searching;
  const showRecents = !state.activeRoute && !showResults && state.recentDestinations.length > 0;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* ── Search + status ───────────────────────────────────── */}
      <div
        style={{
          padding:      "10px 14px 8px",
          background:   "var(--spark-bg)",
          borderBottom: "1px solid var(--spark-border)",
          zIndex:       10,
          flexShrink:   0,
          display:      "flex",
          flexDirection: "column",
          gap:          6,
        }}
      >
        <SearchBar
          placeholder="Search for a place…"
          value={query}
          onChange={setQuery}
          onSubmit={handleSearch}
          showMic
        />
        <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
          <StatusPill
            active={state.gpsAvailable}
            activeColor="var(--spark-success)"
            label={
              state.gpsAvailable
                ? `GPS · ±${state.gpsAccuracy ? Math.round(state.gpsAccuracy) : "?"}m`
                : "GPS unavailable"
            }
            icon={<SparkIcon.Navigate size={9} />}
          />
          {state.gpsAvailable && state.speed !== null && (
            <StatusPill label={`${state.speed} km/h`} active />
          )}
          {state.mapProviderOffline && (
            <StatusPill label="Map offline" active={false} />
          )}
          {state.providerName && !state.mapProviderOffline && (
            <StatusPill label={state.mapReady ? "Map ready" : "Loading map…"} active={state.mapReady} />
          )}
        </div>
      </div>

      {/* ── Map area ──────────────────────────────────────────── */}
      <div className="relative flex-1 overflow-hidden">
        {/* MapLibre container — always in DOM so the map can mount */}
        <div
          ref={mapRef}
          className="absolute inset-0"
          style={{ visibility: state.mapReady ? "visible" : "hidden" }}
        />

        {/* Loading / offline fallback */}
        {!state.mapReady && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3"
            style={{
              background: [
                "repeating-linear-gradient(0deg,transparent,transparent 39px,var(--spark-border) 39px,var(--spark-border) 40px),",
                "repeating-linear-gradient(90deg,transparent,transparent 39px,var(--spark-border) 39px,var(--spark-border) 40px),",
                "var(--spark-bg)",
              ].join(""),
            }}
          >
            <div
              className="flex h-14 w-14 items-center justify-center rounded-2xl"
              style={{ background: "var(--spark-surface)", border: "1px solid var(--spark-border)" }}
            >
              {state.mapProviderOffline
                ? <SparkIcon.Pin size={26} style={{ color: "var(--spark-danger)" }} />
                : <div className="h-6 w-6 animate-spin rounded-full border-2" style={{ borderColor: "var(--spark-border)", borderTopColor: "var(--spark-accent)" }} />
              }
            </div>
            <p className="text-sm font-medium" style={{ color: "var(--spark-text-secondary)" }}>
              {state.mapProviderOffline ? "Map unavailable" : "Loading map…"}
            </p>
            {state.mapProviderOffline && (
              <>
                <p className="text-xs text-center px-8" style={{ color: "var(--spark-text-tertiary)" }}>
                  MapLibre failed to load. Check your internet connection and try again.
                </p>
                <button
                  onClick={() => mapRef.current && initMap(mapRef.current).catch(console.error)}
                  className="rounded-full px-5 py-2 text-sm font-medium transition-all active:scale-95"
                  style={{
                    background: "var(--spark-accent-muted)",
                    border: "1px solid var(--spark-border-focus)",
                    color: "var(--spark-accent)",
                  }}
                >
                  Retry
                </button>
              </>
            )}
          </div>
        )}

        {/* Re-center button */}
        {state.mapReady && state.gpsAvailable && !state.activeRoute && (
          <button
            onClick={handleRecenter}
            className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full transition-all active:scale-90"
            style={{
              background: "var(--spark-surface)",
              border: "1px solid var(--spark-border)",
              boxShadow: "var(--spark-shadow-md)",
              color: "var(--spark-accent)",
            }}
            title="Re-center on my location"
          >
            <SparkIcon.GPS size={18} />
          </button>
        )}

        {/* Search results overlay */}
        {showResults && (
          <div
            className="absolute inset-x-0 top-0 z-20 max-h-full overflow-y-auto"
            style={{ background: "var(--spark-bg)", minHeight: 120 }}
          >
            {searching ? (
              <div className="flex items-center justify-center py-10">
                <div
                  className="h-7 w-7 animate-spin rounded-full border-2"
                  style={{ borderColor: "var(--spark-border)", borderTopColor: "var(--spark-accent)" }}
                />
              </div>
            ) : searchResults.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 gap-2">
                <p className="text-sm" style={{ color: "var(--spark-text-secondary)" }}>No results found</p>
                <p className="text-xs" style={{ color: "var(--spark-text-tertiary)" }}>Try a different search term</p>
              </div>
            ) : (
              <div style={{ padding: "8px 12px", display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                  <p style={{ fontSize: 9.5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.18em", color: "var(--spark-text-tertiary)" }}>
                    {searchResults.length} result{searchResults.length !== 1 ? "s" : ""}
                  </p>
                  <button
                    onClick={() => setSearchResults([])}
                    style={{ fontSize: 10, color: "var(--spark-text-tertiary)", cursor: "pointer", background: "none", border: "none" }}
                  >
                    Clear
                  </button>
                </div>
                {searchResults.map((dest) => (
                  <button
                    key={dest.id}
                    onClick={() => handleNavigate(dest)}
                    style={{
                      display:    "flex",
                      alignItems: "center",
                      gap:        10,
                      width:      "100%",
                      padding:    "8px 10px",
                      borderRadius: "var(--spark-r-md)",
                      background: "var(--spark-surface-raised)",
                      border:     "1px solid var(--spark-border)",
                      textAlign:  "left",
                      cursor:     "pointer",
                      transition: "transform 130ms var(--spark-ease)",
                    }}
                    onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.98)"; }}
                    onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
                  >
                    <div style={{
                      display:        "flex",
                      alignItems:     "center",
                      justifyContent: "center",
                      flexShrink:     0,
                      width:          32,
                      height:         32,
                      borderRadius:   "var(--spark-r-sm)",
                      background:     "var(--spark-accent-muted)",
                    }}>
                      <SparkIcon.Pin size={14} color="var(--spark-accent)" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 12, fontWeight: 500, color: "var(--spark-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                        {dest.name}
                      </p>
                      <p style={{ fontSize: 10.5, color: "var(--spark-text-tertiary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                        {dest.address}
                      </p>
                    </div>
                    <SparkIcon.Navigate size={13} color="var(--spark-accent)" style={{ flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Active route banner + next step */}
        {state.activeRoute && state.destination && (
          <div
            style={{
              position:   "absolute",
              bottom:     0,
              left:       0,
              right:      0,
              zIndex:     10,
              padding:    "0 12px 12px",
              background: "linear-gradient(to top, rgba(4,7,13,0.95) 50%, transparent)",
            }}
          >
            {/* Next step instruction */}
            {state.nextStep && (
              <div style={{
                display:      "flex",
                alignItems:   "center",
                gap:          10,
                marginBottom: 6,
                padding:      "9px 14px",
                borderRadius: "var(--spark-r-md)",
                background:   "var(--spark-accent)",
                boxShadow:    "0 4px 20px rgba(91,147,255,0.4)",
              }}>
                <span style={{ display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, width: 20, height: 20 }}>
                  <SparkIcon.Navigate size={16} color="#fff" />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, color: "#fff", lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {state.nextStep.instruction}
                  </p>
                  {state.nextStep.distanceMetres > 0 && (
                    <p style={{ fontSize: 10.5, color: "rgba(255,255,255,0.72)", lineHeight: 1, marginTop: 2 }}>
                      In {state.nextStep.distanceMetres >= 1000
                        ? `${(state.nextStep.distanceMetres / 1000).toFixed(1)} km`
                        : `${state.nextStep.distanceMetres} m`}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Destination card */}
            <div style={{
              borderRadius: "var(--spark-r-md)",
              overflow:     "hidden",
              background:   "var(--spark-surface)",
              border:       "1px solid var(--spark-border)",
              backdropFilter: "blur(var(--spark-blur))",
              WebkitBackdropFilter: "blur(var(--spark-blur))",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px" }}>
                {/* Navigate icon */}
                <div style={{
                  display: "flex", alignItems: "center", justifyContent: "center",
                  flexShrink: 0, width: 36, height: 36,
                  borderRadius: "var(--spark-r-sm)",
                  background: "var(--spark-accent)",
                  boxShadow: "0 2px 10px rgba(91,147,255,0.35)",
                }}>
                  <SparkIcon.Navigate size={16} color="#fff" />
                </div>

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 12, fontWeight: 600, color: "var(--spark-text-primary)", lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {state.destination.name}
                  </p>
                  <p style={{ fontSize: 10.5, color: "var(--spark-text-secondary)", lineHeight: 1, marginTop: 2 }}>
                    {state.remainingDistance !== null && state.remainingTime !== null
                      ? `${state.remainingDistance} km · ${state.remainingTime} min`
                      : state.routeError ? "Route calculation failed" : "Calculating route…"}
                  </p>
                </div>

                {/* Cancel — 32×32 so X centres perfectly */}
                <button
                  onClick={cancelRoute}
                  title="Cancel route"
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "center",
                    flexShrink: 0, width: 32, height: 32, borderRadius: "50%",
                    background: "var(--spark-danger-bg)",
                    border: "1px solid rgba(255,77,77,0.35)",
                    cursor: "pointer",
                    transition: "transform 130ms var(--spark-ease)",
                  }}
                  onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.9)"; }}
                  onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
                >
                  <SparkIcon.Close size={13} color="var(--spark-danger)" />
                </button>
              </div>

              {state.routeError && (
                <div style={{ padding: "0 12px 8px" }}>
                  <span style={{ fontSize: 10.5, color: "var(--spark-warning)" }}>⚠ {state.routeError}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Recent destinations ───────────────────────────────── */}
      {showRecents && (
        <div
          style={{
            borderTop:  "1px solid var(--spark-border)",
            maxHeight:  "32%",
            overflowY:  "auto",
            flexShrink: 0,
          }}
        >
          <RecentDestinations
            destinations={state.recentDestinations}
            onNavigate={handleNavigate}
          />
        </div>
      )}
    </div>
  );
}

// ─── Status pill ─────────────────────────────────────────────────

function StatusPill({
  label,
  icon,
  active = false,
  activeColor = "var(--spark-accent)",
}: {
  label: string;
  icon?: React.ReactNode;
  active?: boolean;
  activeColor?: string;
}) {
  return (
    <div
      style={{
        display:      "flex",
        alignItems:   "center",
        gap:          4,
        padding:      "2px 8px",
        borderRadius: "var(--spark-r-full)",
        flexShrink:   0,
        background:   active ? "var(--spark-accent-muted)" : "var(--spark-surface-raised)",
        border:       `1px solid ${active ? "rgba(91,147,255,.22)" : "var(--spark-border)"}`,
      }}
    >
      {icon && (
        <span style={{ display: "flex", alignItems: "center", color: active ? activeColor : "var(--spark-text-tertiary)" }}>
          {icon}
        </span>
      )}
      <span style={{
        fontSize:   9.5,
        fontWeight: 500,
        lineHeight: 1,
        color:      active ? activeColor : "var(--spark-text-tertiary)",
      }}>
        {label}
      </span>
    </div>
  );
}

