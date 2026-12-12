/** Moves a public lobby's players into the private match room that was announced. */
import { protectPublicHandoff } from "./publicLaunchPrivacy";
import { tabStorage } from "./tabStorage";
import { useEffect, useRef } from "react";
import { storeLaunch } from "./matchLaunch";
import { gameOf } from "./games";
import { parsePublicRoom } from "./publicLobby";
import type { RoomState } from "./room";
import { roomPath } from "./roomRouting";

/** Everyone waits briefly so the announcement has reached every player before any leave. */
const lingerMs = 1500;
const strandedMs = 2500;

export function useMatchHandoff(state: RoomState | null, id: string, onStranded: () => void): void {
  const stranded = useRef(onStranded);
  stranded.current = onStranded;
  const handoff = state?.handoff;
  const min = state ? (parsePublicRoom(state.code)?.min ?? 2) : 2;
  // The private match plays the game the public lobby was for.
  const game = state ? gameOf(state) : undefined;
  useEffect(() => {
    if (!handoff) return;
    if (!handoff.players.includes(id)) {
      // Late arrival: the lobby emptied into a match, so look for a fresh one.
      const retry = window.setTimeout(() => {
        stranded.current();
      }, strandedMs);
      return () => {
        window.clearTimeout(retry);
      };
    }
    protectPublicHandoff(handoff.code);
    storeLaunch(
      tabStorage,
      { code: handoff.code, host: false, expected: handoff.players.length, min },
      Date.now(),
    );
    const go = window.setTimeout(() => {
      location.assign(roomPath(import.meta.env.BASE_URL, handoff.code, game));
    }, lingerMs);
    return () => {
      window.clearTimeout(go);
    };
  }, [handoff, id, min, game?.origins, game?.targets, game?.rounds, game?.difficulty]);
}
