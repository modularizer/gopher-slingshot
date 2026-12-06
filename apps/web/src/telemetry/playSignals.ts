/** Only fixed event names cross the boundary from game state into public telemetry. */
import { useEffect, useRef } from "react";
import { parsePublicRoom } from "../publicLobby";
import type { RoomState } from "../room";
import type { RoomView } from "../roomView";
import type { TelemetryKey } from "./telemetryEvents";

type Send = (type: TelemetryKey) => void;
let send: Send | undefined;

export function registerPlaySignals(publish: Send): () => void {
  send = publish;
  return () => {
    if (send === publish) send = undefined;
  };
}

export function notePlay(type: TelemetryKey): void {
  send?.(type);
}

export function localPlaying(view: RoomView | null): boolean {
  return view?.me?.spectator === false;
}

export function publicLobbyMarker(state: RoomState | null, playing: boolean): "" | undefined {
  return advertisesPublicLobby(state, playing) ? "" : undefined;
}

function advertisesPublicLobby(state: RoomState | null, playing: boolean): boolean {
  return (
    playing && state?.phase === "lobby" && !state.handoff && Boolean(parsePublicRoom(state.code))
  );
}

function availableRound(state: RoomState, id: string): boolean {
  return (
    state.phase === "reveal" &&
    state.results.some((shot) => shot.playerId === id && shot.status !== "no-shot")
  );
}

export function usePlayMilestones(state: RoomState | null, id: string, playing: boolean): void {
  const joins = useRef(new Set<string>());
  const scored = useRef(new Set<string>());
  const complete = useRef(new Set<string>());
  useEffect(() => {
    if (!state || !playing) return;
    function once(set: Set<string>, localKey: string, event: TelemetryKey): void {
      if (set.has(localKey)) return;
      if (set.size >= 160) set.clear();
      set.add(localKey);
      notePlay(event);
    }
    // These identifiers are for in-memory deduplication only; notePlay gets a fixed enum.
    once(joins.current, state.code, "room.joined");
    const match = state.code + ":" + (state.matchSerial ?? 0).toString();
    if (availableRound(state, id))
      once(scored.current, match + ":" + state.round.toString(), "round.completed");
    if (state.phase === "complete") once(complete.current, match, "match.completed");
  }, [state, id, playing]);
}
