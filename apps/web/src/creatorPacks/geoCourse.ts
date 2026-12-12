/** Bridge verified pack courses and settings into existing room and solo configuration. */
import { materializeCourse, resolveGeography } from "../../../../packages/asset-packs/geoContent";
import {
  mergeGameplaySettings,
  type PackGameplaySettings,
} from "../../../../packages/asset-packs/gameplaySettings";
import { encodeCustomPlaces } from "../customPlaces";
import { currentWorldTargets, parseGame, type Game } from "../games";
import { defaultPlaceDisplay } from "../placeDisplay";
import { defaultResultDelays } from "../resultDelays";
import { courseAddress } from "../roomRouting";
import { roomWithDraft, writeRoomRules, type RoomRuleDraft } from "../roomRuleQuery";
import type { RoomState } from "../room";
import type { LoadedPack } from "./readPack";

export interface PackCourseConfiguration {
  game: Game;
  rules: RoomRuleDraft;
  overrides: PackGameplaySettings;
}

function configure(game: Game, overrides: PackGameplaySettings): PackCourseConfiguration {
  const { shotMode, compassAllowed, resultDelays, placeDisplay } = overrides;
  return {
    game: {
      ...game,
      ...(shotMode !== undefined && { shotMode }),
      ...(compassAllowed !== undefined && { compassAllowed }),
    },
    rules: {
      ...ordinaryRules(overrides),
      ...(resultDelays && { resultDelays: { ...defaultResultDelays, ...resultDelays } }),
      ...(placeDisplay && { placeDisplay: { ...defaultPlaceDisplay, ...placeDisplay } }),
    },
    overrides,
  };
}

function ordinaryRules({
  blind,
  turnSeconds,
  roundGlobeMode,
  toleranceDegrees,
}: PackGameplaySettings): RoomRuleDraft {
  return {
    ...(blind !== undefined && { blind }),
    ...(turnSeconds !== undefined && { turnSeconds }),
    ...(roundGlobeMode !== undefined && { roundGlobeMode }),
    ...(toleranceDegrees !== undefined && { toleranceDegrees }),
  };
}

/** The exact verified bundle's rules. No setting is applied by downloading or previewing it. */
export function courseConfiguration(
  members: readonly LoadedPack[],
  packId: string,
  courseId: string,
): PackCourseConfiguration | undefined {
  const pack = members.find((item) => item.pack.id === packId)?.pack;
  if (!pack?.geography) return undefined;
  const course = pack.geography.courses.find((item) => item.id === courseId);
  if (!course) return undefined;
  const settings = mergeGameplaySettings(members[0]?.pack.settings, pack.settings, course.settings);
  const rows = resolveGeography(members.map((item) => item.pack));
  const { targets, origin } = materializeCourse(rows, packId, course);
  const game = parseGame(
    origin ? encodeCustomPlaces([origin]) : "cities",
    encodeCustomPlaces(targets),
    course.rounds ?? settings.rounds ?? course.targets.length,
    settings.difficulty,
  );
  return game && configure(game, settings);
}

/** A settings-only pack can explicitly be tried with the standard targets. */
export function presetConfiguration(
  members: readonly LoadedPack[],
  packId: string,
): PackCourseConfiguration | undefined {
  const pack = members.find((item) => item.pack.id === packId)?.pack;
  if (!pack?.settings) return undefined;
  const settings = mergeGameplaySettings(members[0]?.pack.settings, pack.settings);
  const game = parseGame("cities", currentWorldTargets, settings.rounds, settings.difficulty);
  return game && configure(game, settings);
}

export function courseGame(
  members: readonly LoadedPack[],
  packId: string,
  courseId: string,
): Game | undefined {
  return courseConfiguration(members, packId, courseId)?.game;
}

export function packCourseRoom(
  state: RoomState,
  configuration: PackCourseConfiguration,
): RoomState {
  const { game, rules, overrides } = configuration;
  const next = roomWithDraft(state, game, {
    ...rules,
    ...(overrides.resultDelays && {
      resultDelays: { ...defaultResultDelays, ...state.resultDelays, ...overrides.resultDelays },
    }),
    ...(overrides.placeDisplay && {
      placeDisplay: { ...defaultPlaceDisplay, ...state.placeDisplay, ...overrides.placeDisplay },
    }),
  });
  return { ...next, ...(game.shotMode === "both" && { shotMode: "both" }) };
}

export function presetSoloAddress(
  base: string,
  configuration: PackCourseConfiguration,
  seed: number,
): string {
  const [path, query] = courseAddress(base, configuration.game, seed).split("?", 2);
  const params = new URLSearchParams(query);
  params.set("solo", "1");
  writeRoomRules(params, configuration.rules);
  return `${path ?? base}?${params.toString()}`;
}
