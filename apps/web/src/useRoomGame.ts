/**
 * Keeps the address and the room's game in step. A host who opened `/<origins>/<targets>` starts a
 * fresh room on that game; everyone's address then follows the room's actual game, so the link
 * they copy always names what is being played.
 */
import { useEffect, useRef } from "react";
import { gameOf, settingsFor, type Game } from "./games";
import { parsePublicRoom } from "./publicLobby";
import { configureRoom, type RoomState } from "./room";
import { roomPath } from "./roomRouting";

export function useRoomGame(
  state: RoomState | null,
  playerId: string,
  wanted: Game | undefined,
  publish: (next: RoomState) => void,
): void {
  const applied = useRef(false);
  const settings = useRef(publish);
  settings.current = publish;
  useEffect(() => {
    if (!state || !wanted || applied.current) return;
    applied.current = true;
    const fresh = state.hostId === playerId && state.phase === "lobby" && state.revision === 0;
    if (!fresh) return;
    const next = settingsFor(wanted, state.originId);
    settings.current(
      configureRoom(
        state,
        next.modeId,
        next.originId,
        next.rounds ?? state.rounds,
        state.blind,
        state.toleranceDegrees,
        next.allowPlayerOrigins,
        next.compassRules ?? state.compassRules,
      ),
    );
  }, [state, playerId, wanted]);
  const code = state?.code;
  const modeId = state?.modeId;
  const personal = state?.allowPlayerOrigins ?? false;
  const originId = state?.originId;
  const rounds = state?.rounds;
  const compassRules = state?.compassRules;
  const heading = compassRules?.heading;
  const map = compassRules?.map;
  useEffect(() => {
    if (!code || modeId === undefined || parsePublicRoom(code)) return;
    const path = roomPath(
      import.meta.env.BASE_URL,
      code,
      gameOf({
        modeId,
        originId,
        allowPlayerOrigins: personal,
        rounds,
        compassRules: { heading: heading ?? true, map: map ?? false },
      }),
    );
    // `mc` allows what `hmc` allows, so an address that says `mc` already describes this room.
    const asMapStart = path.replace("/hmc/", "/mc/");
    if (location.pathname === path || location.pathname === asMapStart) return;
    history.replaceState(null, "", path + location.search);
  }, [code, modeId, originId, personal, rounds, heading, map]);
}
