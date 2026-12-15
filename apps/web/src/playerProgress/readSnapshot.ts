/** Decode the historical local shot format without trusting storage or re-running trajectories. */
import type { GeoPoint } from "@gopher/engine";
import type { ShotCommand } from "../room";

const object = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries<unknown>(Object.entries(value))
    : undefined;
const bounded = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

function point(value: unknown): GeoPoint | undefined {
  const p = object(value);
  if (!p) return undefined;
  const { latitudeDeg, longitudeDeg, heightMeters } = p;
  if (
    !bounded(latitudeDeg, -90, 90) ||
    !bounded(longitudeDeg, -180, 180) ||
    !bounded(heightMeters, -11_000, 25_000)
  )
    return undefined;
  return { latitudeDeg, longitudeDeg, heightMeters };
}

/** Subset shared by the original device records and the metrics reader. */
export interface MetricSnapshot {
  at: number;
  modeId?: string;
  matchKey?: string;
  round?: number;
  officialScore?: number;
  daily?: true;
  origin: { point: GeoPoint; name?: string };
  target: { id: string; point: GeoPoint; name?: string };
  replayLaunch?: ShotCommand;
  shot: { mode: "flight" | "tunnel"; azimuthDeg: number; elevationDeg: number };
  raw: { landing: GeoPoint | null; distanceMeters: number; missMeters: number | null };
}

function locationFields(s: Record<string, unknown>) {
  const origin = object(s.origin);
  const originPoint = point(origin?.point);
  const target = object(s.target);
  const targetPoint = point(target?.point);
  return originPoint && targetPoint && typeof target?.id === "string" && target.id.length <= 4200
    ? {
        origin: { point: originPoint, ...placeName(origin?.name) },
        target: { id: target.id, point: targetPoint, ...placeName(target.name) },
      }
    : undefined;
}

function placeName(value: unknown): { name?: string } {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 140
    ? { name: value }
    : {};
}

function rawFields(value: unknown): MetricSnapshot["raw"] | undefined {
  const raw = object(value);
  if (!raw || !bounded(raw.distanceMeters, 0, 1e9)) return undefined;
  const landing = raw.landing === null ? null : point(raw.landing);
  const miss = raw.missMeters;
  if (landing === undefined || (miss !== null && !bounded(miss, 0, 21e6))) return undefined;
  return { landing, missMeters: miss, distanceMeters: raw.distanceMeters };
}

/** Invalid historical entries are not counted as shots. */
export function readSnapshot(value: unknown): MetricSnapshot | undefined {
  const s = object(value);
  if (!s || !bounded(s.at, 0, 9e15)) return undefined;
  const places = locationFields(s);
  const raw = rawFields(s.raw);
  const shot = shotFields(s.shot);
  const game = gameFields(s.game);
  if (!places || !raw || !shot) return undefined;
  const replayLaunch = replayFields(s.shot, shot);
  const score = object(s.scored)?.score;
  return {
    at: s.at,
    ...places,
    raw,
    shot,
    ...game,
    ...(bounded(score, 0, Number.MAX_SAFE_INTEGER) && { officialScore: score }),
    ...(replayLaunch && { replayLaunch }),
  };
}

function gameFields(
  value: unknown,
): Pick<MetricSnapshot, "modeId" | "matchKey" | "round" | "daily"> {
  const game = object(value);
  if (!game) return {};
  return {
    ...(typeof game.modeId === "string" && game.modeId.length <= 4200 && { modeId: game.modeId }),
    ...(game.daily === true && { daily: true }),
    ...matchKey(game),
    ...(bounded(game.round, 1, 10) && Number.isInteger(game.round) && { round: game.round }),
  };
}

function matchKey(game: Record<string, unknown>): Pick<MetricSnapshot, "matchKey"> {
  if (typeof game.id === "string" && game.id.length <= 128) return { matchKey: game.id };
  if (typeof game.room !== "string" || game.room.length > 64 || !bounded(game.match, 0, 9e15))
    return {};
  return { matchKey: game.room + "#" + String(game.match) };
}

function shotFields(value: unknown): MetricSnapshot["shot"] | undefined {
  const shot = object(value);
  if (!shot) return undefined;
  const { mode, azimuthDeg, elevationDeg } = shot;
  if (mode !== "flight" && mode !== "ballistic" && mode !== "tunnel") return undefined;
  if (!bounded(azimuthDeg, -360, 360) || !bounded(elevationDeg, -90, 90)) return undefined;
  return { mode: mode === "tunnel" ? "tunnel" : "flight", azimuthDeg, elevationDeg };
}

function replayFields(value: unknown, angles: MetricSnapshot["shot"]): ShotCommand | undefined {
  const launch = object(value);
  const id = launch?.launcherId;
  if (
    typeof id !== "string" ||
    !/^[a-z][a-z0-9-]{0,31}$/u.test(id) ||
    !bounded(launch?.power, 0, 1)
  )
    return undefined;
  return {
    launcherId: id,
    power: launch.power,
    azimuthDeg: angles.azimuthDeg,
    elevationDeg: angles.elevationDeg,
  };
}
