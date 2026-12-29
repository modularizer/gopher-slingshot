/**
 * Keeps the address and the room's game in step. A host who opened `/<origins>/<targets>` starts a
 * fresh room on that game; everyone's address then follows the room's actual game, so the link
 * they copy always names what is being played.
 */
import { useContext, useEffect, useRef } from "react";
import { DailyContext } from "./dailyContext";
import { applyDailyMarker } from "./lobbyCourse";
import { gameOf, type Game } from "./games";
import { parsePublicRoom } from "./publicLobby";
import { type RoomState } from "./room";
import { roomWithDraft, type RoomRuleDraft } from "./roomRuleQuery";
import { difficultyOf } from "./roomDifficulty";
import { roomPath } from "./roomRouting";

export function useRoomGame(
  state: RoomState | null,
  wanted: Game,
  rules?: RoomRuleDraft,
): React.RefObject<(room: RoomState) => RoomState> {
  const daily = useContext(DailyContext);
  const initial = useRef<(room: RoomState) => RoomState>((room) => room);
  initial.current = (room) => {
    const configured = roomWithDraft(room, wanted, parsePublicRoom(room.code) ? undefined : rules);
    return daily ? applyDailyMarker(configured, daily) : configured;
  };
  const code = state?.code;
  const modeId = state?.modeId;
  const personal = state?.allowPlayerOrigins ?? false;
  const originId = state?.originId;
  const rounds = state?.rounds;
  const difficulty = state ? difficultyOf(state) : undefined;
  const shotMode = state?.shotMode;
  const compassAllowed = state?.compassAllowed;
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
        difficulty,
        shotMode,
        compassAllowed,
      }),
    );
    if (location.pathname === path) return;
    history.replaceState(null, "", path + location.search);
  }, [code, modeId, originId, personal, rounds, difficulty, shotMode, compassAllowed]);
  return initial;
}
