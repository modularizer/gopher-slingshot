/** Shared online count and public activity panel, outside the aiming UI. */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { OnlineActivityDialog } from "./OnlineActivityDialog";
import type { OnlineSummary } from "./onlinePresence";
import { publicDirectoryPath } from "./publicActivityWire";

const Count = createContext<{ summary: OnlineSummary | undefined } | null>(null);
let pageId: string | undefined;
let regionId: string | undefined;

function activeView(): { phase: "b" | "g" | "l"; publicRoom?: string } {
  if (document.querySelector('[data-game-phase="aim"], [data-game-phase="reveal"], .match-results'))
    return { phase: "g" };
  if (!document.querySelector('[data-game-phase="lobby"]')) return { phase: "b" };
  if (!document.querySelector("[data-public-waiting]")) return { phase: "l" };
  const path = publicDirectoryPath(location.pathname.slice(import.meta.env.BASE_URL.length));
  return path ? { phase: "l", publicRoom: path } : { phase: "l" };
}

function storedPreference(): Pick<Storage, "getItem" | "setItem"> {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined };
  }
}

export function OnlinePresence({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}): React.JSX.Element {
  const [summary, setSummary] = useState<OnlineSummary>();
  useEffect(() => {
    if (!enabled) return;
    const control = new AbortController();
    const start = window.setTimeout(() => {
      void import("./onlinePresence")
        .then(async ({ connectOnlinePresence, presenceId }) => {
          if (control.signal.aborted) return;
          const storage = storedPreference();
          pageId ??= presenceId(storage, Date.now());
          regionId ??= presenceId(storage, Date.now(), "gopher-country-presence-v1");
          await connectOnlinePresence(pageId, regionId, control.signal, setSummary, activeView);
        })
        .catch(() => {
          if (!control.signal.aborted) setSummary(undefined);
        });
    }, 1_000);
    return () => {
      control.abort();
      window.clearTimeout(start);
      setSummary(undefined);
    };
  }, [enabled]);
  return <Count.Provider value={enabled ? { summary } : null}>{children}</Count.Provider>;
}

export function OnlineCount(): React.JSX.Element | null {
  const online = useContext(Count);
  return online ? <OnlineActivityDialog summary={online.summary} /> : null;
}
