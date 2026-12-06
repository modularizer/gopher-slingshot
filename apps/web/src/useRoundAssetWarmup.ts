/** Schedule known launch scenery after the lobby becomes usable, never during active aim. */
import { useEffect, useMemo, useRef } from "react";
import { backgroundAssetPolicy } from "./backgroundAssetPolicy";
import type { RoomPlayer, RoomState } from "./room";
import { ownsLocation } from "./roomEach";
import { roundWarmPlan } from "./roundWarmPlan";

export function useRoundAssetWarmup(
  state: RoomState,
  me: RoomPlayer | undefined,
  personal: string | undefined,
  lobbyReady: boolean | undefined,
  personalCamera = false,
): void {
  const plan = useMemo(() => {
    const upcoming = roundWarmPlan(state, personal);
    const first = state.phase === "reveal" ? 1 : 0;
    return upcoming
      .slice(first)
      .filter(({ origin }) => !personalCamera || !ownsLocation(origin, personal));
  }, [state, personal, personalCamera]);
  const schedule = JSON.stringify(plan);
  const latestPlan = useRef({ plan, costume: me?.costumeId });
  latestPlan.current = { plan, costume: me?.costumeId };
  const lobby = state.phase === "lobby";
  const ready = lobby ? lobbyReady !== undefined : state.phase === "reveal";
  const enabled = Boolean(me && !me.spectator && ready);

  useEffect(() => {
    if (!enabled) return;
    return idleTask(() => latestPlan.current, lobby);
  }, [enabled, lobby, schedule]);
}

function idleTask(
  readPlan: () => { plan: ReturnType<typeof roundWarmPlan>; costume: string | undefined },
  lobby: boolean,
): () => void {
  let disposed = false;
  let cleanup: (() => void) | undefined;
  void import("./idleAssetQueue")
    .then(({ runIdleAssetQueue }) => {
      if (disposed) return;
      cleanup = runIdleAssetQueue(
        (signal) => {
          const policy = backgroundAssetPolicy();
          if (policy === "off" || (!lobby && policy === "first-round")) return;
          const planned = readPlan();
          const plan = planned.plan.slice(0, policy === "first-round" ? 1 : undefined);
          const outfit = lobby ? (planned.costume ?? "classic") : undefined;
          if (!plan.length && !outfit) return;
          void import("./roundAssetWarmup")
            .then(({ warmRoundAssets }) => warmRoundAssets(plan, signal, outfit, lobby))
            .catch((error: unknown) => {
              if (!signal.aborted) console.debug("Round assets not preloaded.", error);
            });
        },
        lobby ? 240 : 1_000,
      );
    })
    .catch((error: unknown) => {
      if (!disposed) console.debug("Round asset queue unavailable.", error);
    });
  return () => {
    disposed = true;
    cleanup?.();
  };
}

/** A quick lobby departure can skip wardrobe warmup; retry during an idle aim screen. */
export function useAimReplayWarmup(costume: string | undefined, enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !costume || backgroundAssetPolicy() === "off") return;
    let canceled = false;
    let cleanup: (() => void) | undefined;
    void import("./idleAssetQueue")
      .then(({ runIdleAssetQueue }) => {
        if (canceled) return;
        let started = false;
        cleanup = runIdleAssetQueue((signal) => {
          if (started || signal.aborted) return;
          started = true;
          void import("./roundAssetWarmup")
            .then(async ({ warmCostume }) => {
              signal.throwIfAborted();
              await warmCostume(costume, signal, true);
            })
            .catch(() => {
              started = false;
            });
        }, 500);
      })
      .catch(() => undefined);
    return () => {
      canceled = true;
      cleanup?.();
    };
  }, [costume, enabled]);
}
