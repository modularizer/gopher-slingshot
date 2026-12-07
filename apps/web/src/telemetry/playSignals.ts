/** Only fixed event names cross the boundary from game state into public telemetry. */
import { useEffect, useRef } from "react";
import { plainRoomCode } from "../publicLobby";
import { discoverableRoomCode } from "../publicActivityWire";
import type { RoomState } from "../room";
import type { RoomView } from "../roomView";
import {
  markPrivateGameEnded,
  privateGameScope,
  privateLobbyScope,
  releasePrivateGame,
  sendPrivateHistoryEvent,
} from "./privateHistory";
import { isTelemetryKey, roundCounter, type TelemetryKey } from "./telemetryEvents";

type Send = (type: TelemetryKey) => void;
let send: Send | undefined;

export function registerPlaySignals(publish: Send): () => void {
  send = publish;
  return () => {
    if (send === publish) send = undefined;
  };
}

function tryReport(report: Send | undefined, key: TelemetryKey): void {
  try {
    report?.(key);
  } catch {
    // An optional diagnostic must not interrupt a permission action or shot.
  }
}

export function notePlay(type: TelemetryKey): void {
  if (isTelemetryKey(type)) tryReport(send, type);
}

export function localPlaying(view: RoomView | null, localOnly = false): boolean {
  return !localOnly && view?.me?.spectator === false;
}

export function publicLobbyMarker(state: RoomState | null, playing: boolean): "" | undefined {
  return advertisesPublicLobby(state, playing) ? "" : undefined;
}

function advertisesPublicLobby(state: RoomState | null, playing: boolean): boolean {
  return (
    playing &&
    state?.phase === "lobby" &&
    !state.handoff &&
    discoverableRoomCode(plainRoomCode(state.code))
  );
}

type MilestoneState = Pick<
  RoomState,
  "code" | "phase" | "round" | "matchSerial" | "matchSeed" | "results"
>;

function roundActive(state: MilestoneState | null): boolean {
  return state?.phase === "aim" || state?.phase === "reveal";
}

export function roundMarker(state: RoomState | null, playing: boolean): number | undefined {
  return state && playing && roundActive(state) ? state.round + 1 : undefined;
}

export function noteRoundFired(round: number, playing: boolean, privateSolo = false): void {
  const publish = playing ? notePlay : privateSolo ? sendPrivateHistoryEvent : undefined;
  if (!publish) return;
  publish("round.fired");
  const counter = roundCounter(round + 1, "fired");
  if (counter) publish(counter);
}

export function noteMatchRestart(playing: boolean, privateSolo = false): void {
  if (playing) notePlay("match.restarted");
  else if (privateSolo) sendPrivateHistoryEvent("match.restarted");
}

/** Remember only keys used for deduplication in this mounted player. Never send them. */
export function createPlayMilestones(report: Send) {
  const seen = new Set<string>();
  function first(localKey: string): boolean {
    if (seen.has(localKey)) return false;
    if (seen.size >= 512) {
      const oldest = seen.values().next().value;
      if (oldest !== undefined) seen.delete(oldest);
    }
    seen.add(localKey);
    return true;
  }
  function once(context: string, key: TelemetryKey | undefined): void {
    if (key && first(JSON.stringify([context, key]))) tryReport(report, key);
  }
  return function observe(state: MilestoneState, id: string, costume: string | undefined): void {
    if (state.phase === "lobby") {
      once(state.code, "room.joined");
      return;
    }
    const match = JSON.stringify([state.code, state.matchSerial, state.matchSeed]);
    const round = state.round + 1;
    if (roundActive(state)) {
      once(match, roundCounter(round, "reached"));
      // Count one resolved costume per match, not carousel previews or every round.
      const choice = `costume.${costume ?? ""}`;
      if (isTelemetryKey(choice) && first(JSON.stringify([match, "costume"])))
        tryReport(report, choice);
    }
    if (
      (state.phase === "reveal" || state.phase === "complete") &&
      state.results.some((shot) => shot.playerId === id && shot.status !== "no-shot")
    ) {
      once(JSON.stringify([match, round]), "round.completed");
      once(match, roundCounter(round, "completed"));
    }
    if (state.phase === "complete") once(match, "match.completed");
  };
}

export function usePlayMilestones(
  state: RoomState | null,
  id: string,
  playing: boolean,
  view: RoomView | null,
  solo = false,
): void {
  const costume = view?.me?.costumeId;
  const reports = playing || (solo && localPlaying(view));
  const milestones = useRef<ReturnType<typeof createPlayMilestones> | undefined>(undefined);
  useEffect(() => releasePrivateGame, []);
  useEffect(() => {
    if (!state || !reports) {
      releasePrivateGame();
      return;
    }
    const phase = state.phase;
    if (phase === "lobby")
      privateLobbyScope(JSON.stringify([state.code, state.matchSerial, state.matchSeed]));
    else
      privateGameScope(
        JSON.stringify([state.code, state.matchSerial, state.matchSeed]),
        solo ? "solo" : "group",
      );
    milestones.current ??= createPlayMilestones(solo ? sendPrivateHistoryEvent : notePlay);
    milestones.current(state, id, costume);
    if (phase === "complete") markPrivateGameEnded();
  }, [state, id, reports, costume, solo]);
}
