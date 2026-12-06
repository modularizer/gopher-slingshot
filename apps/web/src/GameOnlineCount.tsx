/** Shared online count for the landing and lobby, outside the gameplay and loading paths. */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const Count = createContext<number | undefined>(undefined);
let pageId: string | undefined;

export function OnlinePresence({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}): React.JSX.Element {
  const [count, setCount] = useState<number>();
  useEffect(() => {
    if (!enabled) return;
    const control = new AbortController();
    const start = window.setTimeout(() => {
      void import("./onlinePresence")
        .then(async ({ connectOnlinePresence, presenceId }) => {
          if (control.signal.aborted) return;
          pageId ??= presenceId(window.localStorage, Date.now());
          await connectOnlinePresence(pageId, control.signal, setCount);
        })
        .catch(() => {
          if (!control.signal.aborted) setCount(undefined);
        });
    }, 1_000);
    return () => {
      control.abort();
      window.clearTimeout(start);
      setCount(undefined);
    };
  }, [enabled]);
  return <Count.Provider value={enabled ? count : undefined}>{children}</Count.Provider>;
}

export function OnlineCount(): React.JSX.Element | null {
  const count = useContext(Count);
  if (count === undefined) return null;
  return (
    <small className="game-online-count" title="Estimated online across all rooms">
      {count.toLocaleString()} online
    </small>
  );
}
