/** Load video recording only if a player asks for a replay file. */
import { lazy, Suspense, useSyncExternalStore } from "react";
import { activeReplayExport, showReplayExport, subscribeReplayExport } from "./replayExportPort";

const ReplayExportDialog = lazy(() => import("./ReplayExportDialog"));
function close(): void {
  showReplayExport(null);
}

export function ReplayExportHost(): React.JSX.Element | null {
  const request = useSyncExternalStore(subscribeReplayExport, activeReplayExport);
  if (!request) return null;
  return (
    <Suspense
      fallback={
        <p className="replay-export-boot" role="status">
          Opening video export…
        </p>
      }
    >
      <ReplayExportDialog request={request} close={close} />
    </Suspense>
  );
}
