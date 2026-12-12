/** Shared online count and public activity panel, outside the aiming UI. */
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import {
  canRunSupplemental,
  monitorSupplementalBudget,
  requireReadyRoom,
  startOnSupplementalBudget,
} from "./supplementalBudget";
import { OnlineActivityDialog } from "./OnlineActivityDialog";
import type { OnlineSummary } from "./onlinePresence";
import { publicDirectoryPath, type MatchPresence } from "./publicActivityWire";

const Count = createContext<{ summary: OnlineSummary | undefined } | null>(null);
let pageId: string | undefined;
let regionId: string | undefined;
let matchId: string | undefined;

function activeView(): { phase: "b" | "g" | "l"; publicRoom?: string; match?: MatchPresence } {
  const match = document.querySelector("[data-active-match]")?.getAttribute("data-active-match");
  if (document.querySelector('[data-game-phase="aim"], [data-game-phase="reveal"]')) {
    if (match === "solo" || match === "group") return { phase: "g", match };
    return { phase: "g" };
  }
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
  ratingEnabled = enabled,
  waitForRoom = false,
  children,
}: {
  enabled: boolean;
  ratingEnabled?: boolean;
  waitForRoom?: boolean;
  children: ReactNode;
}): React.JSX.Element {
  const [summary, setSummary] = useState<OnlineSummary>();
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = (): void => {
      setOnline(navigator.onLine);
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useLayoutEffect(() => {
    requireReadyRoom(waitForRoom);
  }, [waitForRoom]);
  useEffect(() => {
    if (!enabled && !ratingEnabled) return;
    return monitorSupplementalBudget();
  }, [enabled, ratingEnabled]);
  useEffect(() => {
    if (!enabled || !online) return;
    const release = startOnSupplementalBudget(async (signal) => {
      const { connectOnlinePresence, presenceId } = await import("./onlinePresence");
      if (signal.aborted) return;
      const storage = storedPreference();
      pageId ??= presenceId(storage, Date.now());
      regionId ??= presenceId(storage, Date.now(), "gopher-country-presence-v1");
      matchId ??= presenceId(storage, Date.now(), "gopher-match-presence-v1");
      await connectOnlinePresence(
        pageId,
        regionId,
        matchId,
        signal,
        setSummary,
        activeView,
        canRunSupplemental,
      );
    });
    return () => {
      release();
      setSummary(undefined);
    };
  }, [enabled, online]);
  useEffect(() => {
    if (!ratingEnabled || !online) return;
    return startOnSupplementalBudget(async (signal) => {
      const [{ connectRatingGrid }, { presenceId }] = await Promise.all([
        import("./playerProgress/ratingGrid"),
        import("./onlinePresence"),
      ]);
      if (signal.aborted) return;
      const id = presenceId(storedPreference(), Date.now(), "gopher-rating-grid-id-v1").slice(
        0,
        12,
      );
      await connectRatingGrid(
        id,
        signal,
        () => activeView().phase !== "g",
        undefined,
        canRunSupplemental,
      );
    });
  }, [ratingEnabled, online]);
  return <Count.Provider value={enabled && online ? { summary } : null}>{children}</Count.Provider>;
}

export function OnlineCount(): React.JSX.Element | null {
  const online = useContext(Count);
  return online ? <OnlineActivityDialog summary={online.summary} /> : null;
}
