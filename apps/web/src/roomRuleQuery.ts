/** Optional private-room rules carried by links to a not-yet-created room. */
import { publicRoomCourseOrigin } from "./publicLaunchPrivacy";
import type { RoomControls } from "./roomControls";
import { defaultGame, settingsFor, type Game } from "./games";
import { allowedRoomOrigin, validOriginId } from "./launchOrigins";
import { findMode } from "./locations";
import { defaultPlaceDisplay, isPlaceDisplay } from "./placeDisplay";
import { defaultResultDelays, validResultDelays } from "./resultDelays";
import { configureRoom, type RoomState } from "./room";
import { isRoundGlobeMode } from "./roundGlobeMode";
import { validTurnLimit } from "./turnTiming";

export const toleranceChoices = [0, 0.5, 1, 2, 3] as const;
export type RoomRuleDraft = Partial<
  Pick<
    RoomState,
    | "originId"
    | "turnSeconds"
    | "roundGlobeMode"
    | "resultDelays"
    | "placeDisplay"
    | "blind"
    | "toleranceDegrees"
  >
>;

function numberParam(params: URLSearchParams, key: string): number | undefined {
  const text = params.get(key);
  return text !== null && /^\d{1,3}(?:\.5)?$/.test(text) ? Number(text) : undefined;
}

function gameRules(params: URLSearchParams): RoomRuleDraft {
  const rules: RoomRuleDraft = {};
  const origin = params.get("origin");
  if (validOriginId(origin)) rules.originId = origin;
  const turn = numberParam(params, "turn");
  if (validTurnLimit(turn) && turn !== 0) rules.turnSeconds = turn;
  if (params.get("scores") === "live") rules.blind = false;
  const tolerance = numberParam(params, "tolerance");
  if (
    tolerance !== undefined &&
    tolerance !== 1 &&
    toleranceChoices.some((choice) => choice === tolerance)
  )
    rules.toleranceDegrees = tolerance;
  return rules;
}

function presentationRules(params: URLSearchParams): RoomRuleDraft {
  const rules: RoomRuleDraft = {};
  const shots = params.get("shots");
  if (isRoundGlobeMode(shots) && shots !== "sequential") rules.roundGlobeMode = shots;
  const resultDelays = readDelays(params);
  const placeDisplay = readPlaceDisplay(params);
  return { ...rules, ...(resultDelays && { resultDelays }), ...(placeDisplay && { placeDisplay }) };
}

function readDelays(params: URLSearchParams) {
  const delays = {
    globeSeconds: numberParam(params, "globe") ?? defaultResultDelays.globeSeconds,
    podiumSeconds: numberParam(params, "podium") ?? defaultResultDelays.podiumSeconds,
  };
  if (
    validResultDelays(delays) &&
    (delays.globeSeconds !== defaultResultDelays.globeSeconds ||
      delays.podiumSeconds !== defaultResultDelays.podiumSeconds)
  )
    return delays;
  return undefined;
}

function readPlaceDisplay(params: URLSearchParams) {
  const display = {
    target: params.get("targetDetail") ?? defaultPlaceDisplay.target,
    origin: params.get("originDetail") ?? defaultPlaceDisplay.origin,
  };
  if (isPlaceDisplay(display) && (display.target !== "full" || display.origin !== "full"))
    return display;
  return undefined;
}

export function readRoomRules(params: URLSearchParams): RoomRuleDraft | undefined {
  const rules = { ...gameRules(params), ...presentationRules(params) };
  return Object.keys(rules).length > 0 ? rules : undefined;
}

export function writeRoomRules(params: URLSearchParams, rules: RoomRuleDraft | undefined): void {
  if (!rules) return;
  if (rules.originId !== undefined) params.set("origin", rules.originId);
  if (rules.turnSeconds) params.set("turn", rules.turnSeconds.toString());
  if (rules.roundGlobeMode === "simultaneous") params.set("shots", rules.roundGlobeMode);
  if (rules.blind === false) params.set("scores", "live");
  if (rules.toleranceDegrees !== undefined && rules.toleranceDegrees !== 1)
    params.set("tolerance", rules.toleranceDegrees.toString());
  writePresentation(params, rules);
}

function writePresentation(params: URLSearchParams, rules: RoomRuleDraft): void {
  if (rules.resultDelays && rules.resultDelays.globeSeconds !== defaultResultDelays.globeSeconds)
    params.set("globe", rules.resultDelays.globeSeconds.toString());
  if (rules.resultDelays && rules.resultDelays.podiumSeconds !== defaultResultDelays.podiumSeconds)
    params.set("podium", rules.resultDelays.podiumSeconds.toString());
  if (rules.placeDisplay && rules.placeDisplay.target !== "full")
    params.set("targetDetail", rules.placeDisplay.target);
  if (rules.placeDisplay && rules.placeDisplay.origin !== "full")
    params.set("originDetail", rules.placeDisplay.origin);
}

/** Apply a builder's validated choices against the selected game, not the default target pool. */
export function roomWithDraft(
  state: RoomState,
  game: Game = defaultGame,
  rules: RoomRuleDraft = {},
): RoomState {
  const next = settingsFor(game, state.originId);
  const { originId, ...rest } = rules;
  const origin =
    originId !== undefined && allowedRoomOrigin(originId, findMode(next.modeId)?.ids ?? [])
      ? publicRoomCourseOrigin(state.code, originId)
      : next.originId;
  const configured = configureRoom(
    state,
    next.modeId,
    origin,
    next.rounds ?? state.rounds,
    rules.blind ?? state.blind,
    rules.toleranceDegrees ?? state.toleranceDegrees,
    next.allowPlayerOrigins,
    next.compassRules,
    next.difficulty,
  );
  return { ...configured, ...selectedShotRules(next), ...rest };
}

function selectedShotRules(next: ReturnType<typeof settingsFor>): {
  shotMode?: NonNullable<RoomControls["shotMode"]>;
  compassAllowed?: boolean;
} {
  return {
    ...(next.shotMode !== undefined && { shotMode: next.shotMode }),
    ...(next.compassAllowed !== undefined && { compassAllowed: next.compassAllowed }),
  };
}
