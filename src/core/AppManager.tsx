import { useOsStore } from "./osStore";
import { LifecycleBoundary } from "./LifecycleBoundary";
import { appRegistry } from "./AppRegistry";

export function AppManager() {
  const currentApp = useOsStore((s) => s.currentApp);
  const entry = appRegistry[currentApp];

  if (!entry) return null;

  const Screen = entry.component;

  return (
    <div
      key={currentApp}
      className="h-full w-full"
      style={{
        overflowY: entry.scrollable ? "auto" : "hidden",
        overflowX: "hidden",
        animation: `spark-fade var(--spark-dur-enter) var(--spark-ease) both`,
      }}
    >
      <div
        style={{
          padding:   entry.scrollable
            ? "var(--spark-content-py) var(--spark-content-px) calc(var(--spark-content-py) * 1.5)"
            : "0",
          height:    entry.scrollable ? "auto" : "100%",
          minHeight: entry.scrollable ? "100%" : undefined,
        }}
      >
        <LifecycleBoundary appId={currentApp}>
          <Screen />
        </LifecycleBoundary>
      </div>
    </div>
  );
}
