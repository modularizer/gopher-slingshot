/** Bind the action only after a valid local landing is revealed. */
import type { RefObject } from "react";
import type { mountMatchGlobe } from "./matchGlobeScene";
import type { RoundGlobeShot } from "./roundGlobe";
import type { RoomState } from "./room";

export function roundLandingControls({
  shots,
  state,
  localId,
  finished,
  fallback,
  full,
  toggle,
  globeRef,
}: {
  shots: readonly RoundGlobeShot[] | undefined;
  state: RoomState;
  localId: string | undefined;
  finished: boolean;
  fallback: boolean;
  full: boolean;
  toggle: () => void;
  globeRef: RefObject<ReturnType<typeof mountMatchGlobe> | null>;
}) {
  const landing =
    finished && !fallback ? shots?.find((shot) => shot.local && shot.fired)?.landing : undefined;
  return {
    toggle() {
      if (full) globeRef.current?.stopLanding();
      toggle();
    },
    findLanding: landing
      ? () => {
          if (!full) toggle();
          const costume = state.players.find((p) => p.id === localId)?.costumeId ?? "classic";
          void globeRef.current?.findLanding?.(landing, costume);
        }
      : undefined,
  };
}

/** Court bonuses update the shown score without changing or rebuilding the trajectory. */
export function withLiveRoundScore(
  shot: RoundGlobeShot,
  results: RoomState["results"],
): RoundGlobeShot {
  const display = results.find((row) => row.playerId === shot.playerId);
  return display && display.score !== shot.score ? { ...shot, score: display.score } : shot;
}
