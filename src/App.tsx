import { useCallback, useEffect, useState } from "react";
import { bootSpark }    from "./core/bootManager";
import { BootScreen }   from "./core/BootScreen";
import { VehicleShell } from "./shells/vehicle/VehicleShell";
import { useOsStore }   from "./core/osStore";

function App() {
  const theme     = useOsStore((s) => s.theme);

  // Whether the boot overlay is still mounted.
  // Stays true until BootScreen signals its collapse is done.
  const [bootVisible,  setBootVisible]  = useState(true);
  // Whether the shell has faded in.
  const [shellVisible, setShellVisible] = useState(false);

  useEffect(() => {
    bootSpark();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Called by BootScreen after the ring-collapse animation finishes.
  const handleCollapseComplete = useCallback(() => {
    // Remove the boot overlay — it returned null already at this point
    // but we unset this flag to stop rendering the wrapper div too.
    setBootVisible(false);
    // Fade the shell in immediately after the overlay lifts
    setShellVisible(true);
  }, []);

  return (
    <div
      className={`theme-${theme}`}
      style={{
        height:     "100dvh",
        width:      "100dvw",
        overflow:   "hidden",
        fontFamily: "var(--spark-font-body)",
        position:   "relative",
      }}
    >
      {/* Shell — always mounted but invisible until boot finishes */}
      <div
        style={{
          position:   "absolute",
          inset:      0,
          zIndex:     10,
          opacity:    shellVisible ? 1 : 0,
          transition: shellVisible ? "opacity 450ms var(--spark-ease)" : "none",
        }}
      >
        <VehicleShell />
      </div>

      {/* Boot overlay — stays on top until collapse animation ends.
          BootScreen returns null after collapse so this wrapper
          becomes invisible naturally, then we unmount it entirely. */}
      {bootVisible && (
        <div style={{ position: "absolute", inset: 0, zIndex: 20 }}>
          <BootScreen onCollapseComplete={handleCollapseComplete} />
        </div>
      )}
    </div>
  );
}

export default App;
