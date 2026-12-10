/** Turns "the settings as the lobby now wants them" into the events that change the room to match. */
import { difficultyOf, difficultyRules } from "./roomDifficulty";
import { resultDelaysFor } from "./resultDelays";
import type { RoomState } from "./room";
import type { RoomEventBody } from "./roomLog";
import { placeDisplayOf } from "./placeDisplay";
import { defaultRoundGlobeMode, type RoundGlobeMode } from "./roundGlobeMode";

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

type Setting = (room: RoomState) => unknown;
const configSettings: readonly Setting[] = [
  (room) => room.modeId,
  (room) => room.originId,
  (room) => room.rounds,
  (room) => room.blind,
  (room) => room.toleranceDegrees,
  (room) => room.allowPlayerOrigins ?? false,
  (room) => room.dailyCourse,
  difficultyOf,
  (room) => room.shotMode ?? "both",
  (room) => room.compassAllowed,
];
const configChanged = (from: RoomState, to: RoomState): boolean =>
  configSettings.some((read) => !sameJson(read(from), read(to)));

function configEvent(from: RoomState, to: RoomState): RoomEventBody {
  const difficulty = difficultyOf(to);
  return {
    kind: "config",
    modeId: to.modeId,
    originId: to.originId,
    rounds: to.rounds,
    blind: to.blind,
    toleranceDegrees: to.toleranceDegrees,
    allowPlayerOrigins: to.allowPlayerOrigins ?? false,
    compassRules: difficultyRules(difficulty).compass,
    dailyCourse: to.dailyCourse ?? null,
    ...(difficulty !== difficultyOf(from) && { difficulty }),
    ...(from.shotMode !== to.shotMode && { shotMode: to.shotMode ?? "both" }),
    ...(to.compassAllowed !== undefined && { compassAllowed: to.compassAllowed }),
  };
}

const globeOf = (room: RoomState): RoundGlobeMode => room.roundGlobeMode ?? defaultRoundGlobeMode;

/** Events for every lobby setting that differs between `from` and `to`; none when nothing changed. */
export function settingsEvents(from: RoomState, to: RoomState): RoomEventBody[] {
  const events: (RoomEventBody | false)[] = [
    configChanged(from, to) && configEvent(from, to),
    (from.turnSeconds ?? 0) !== (to.turnSeconds ?? 0) && {
      kind: "turn-limit",
      seconds: to.turnSeconds ?? 0,
    },
    !sameJson(resultDelaysFor(from), resultDelaysFor(to)) && {
      kind: "result-delays",
      delays: resultDelaysFor(to),
    },
    globeOf(from) !== globeOf(to) && { kind: "globe-mode", mode: globeOf(to) },
    !sameJson(placeDisplayOf(from), placeDisplayOf(to)) && {
      kind: "place-display",
      display: placeDisplayOf(to),
    },
  ];
  return events.filter((event): event is RoomEventBody => event !== false);
}
