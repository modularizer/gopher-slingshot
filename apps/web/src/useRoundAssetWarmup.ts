/** Run the background round queue only after the lobby has settled; stop stale queues. */
import { useEffect, useMemo, useRef } from "react";
import type { RoomPlayer, RoomState } from "./room";
import { ownsLocation } from "./roomEach";
import { roundWarmPlan } from "./roundWarmPlan";

type SaveData = Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };

export function useRoundAssetWarmup(
  state: RoomState,
  me: RoomPlayer | undefined,
  personal: string | undefined,
  lobbyReady: boolean | undefined,
  personalCamera = false,
): void {
  const plan = useMemo(
    () =>
      roundWarmPlan(state, personal).filter(
        ({ origin }) => !personalCamera || !ownsLocation(origin, personal),
      ),
    [state, personal, personalCamera],
  );
  const schedule = JSON.stringify(plan);
  const latestPlan = useRef(plan);
  latestPlan.current = plan;
  const lobby = state.phase === "lobby";
  const enabled = Boolean(me) && state.phase !== "complete" && (!lobby || lobbyReady !== undefined);
  const outfit = me?.costumeId ?? me?.costumePreferences?.[0];

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const connection = (navigator as SaveData).connection;
    if (connection?.saveData || connection?.effectiveType === "slow-2g") return;
    const current = latestPlan.current;
    const run = (): void => {
      if (document.visibilityState === "hidden") return;
      // A lobby that stayed on lightweight 3D should not immediately fetch full models here.
      const costume = lobby && lobbyReady !== false ? (outfit ?? "classic") : undefined;
      void import("./roundAssetWarmup")
        .then(({ warmRoundAssets }) => warmRoundAssets(current, costume, controller.signal))
        .catch(() => {});
    };
    const timer = setTimeout(run, lobby ? 180 : 750);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, lobby, lobbyReady, outfit, schedule]);
}
