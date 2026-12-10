/** Match rules shared by room setup, routes, and shot validation. */
import { defaultDifficulty, parseDifficulty, type Difficulty } from "./roomDifficulty";

export type ShotMode = "both" | "launch" | "dig";
export interface RoomControls {
  shotMode?: ShotMode | undefined;
  compassAllowed?: boolean | undefined;
}

export function isShotMode(value: unknown): value is ShotMode {
  return value === "both" || value === "launch" || value === "dig";
}

export function restrictElevation(mode: ShotMode | undefined, elevation: number): number {
  if (mode === "launch") return Math.max(0, elevation);
  if (mode === "dig") return Math.min(-0.1, elevation);
  return elevation;
}

export function isPermittedElevation(mode: ShotMode | undefined, elevation: number): boolean {
  if (mode === "launch") return elevation >= 0;
  if (mode === "dig") return elevation < 0;
  return true;
}

/** Optional suffixes leave old links and default public-room identities byte-for-byte intact. */
export function controlSegment(
  level: Difficulty | undefined,
  controls: RoomControls,
): string | undefined {
  const shot = controls.shotMode && controls.shotMode !== "both" ? controls.shotMode : undefined;
  const compass =
    controls.compassAllowed === undefined
      ? undefined
      : controls.compassAllowed
        ? "compass"
        : "nocompass";
  if (!shot && !compass) return level;
  return [level ?? defaultDifficulty, shot, compass].filter(Boolean).join("~");
}

export function parseControlSegment(
  value: string | undefined,
): (RoomControls & { difficulty: Difficulty }) | undefined {
  if (!value) return;
  const [token, ...rest] = value.split("~");
  const difficulty = parseDifficulty(token);
  if (!difficulty) return;
  const controls: RoomControls = {};
  for (const item of rest) {
    if (controls.shotMode === undefined && (item === "launch" || item === "dig"))
      controls.shotMode = item;
    else if (controls.compassAllowed === undefined && (item === "compass" || item === "nocompass"))
      controls.compassAllowed = item === "compass";
    else return;
  }
  return { difficulty, ...controls };
}
