/**
 * A shareable recap lives entirely in its address: `/recap?v=5&n=<name>&t=<tolerance>&s=<rounds>`.
 * Each round is `target_origin_launcher_azimuth_elevation_power` (or `target_origin_-` for a turn
 * that passed with no shot), rounds are joined with `~`. New links can include a display-only snapshot
 * of the match and round scores; legacy links recompute scores from the original measurements.
 */
import {
  aimScoringRule,
  landingScoringRule,
  longRouteScoringRule,
  routeAimScoringRule,
  type ScoringRule,
} from "@gopher/engine";
import { formatSeed, parseSeed } from "./courseSeed";
import { validDailyNumber, validDate } from "./dailyChallenge";
import { featuredOrigin } from "./featuredOrigins";
import type { ArchivedShot } from "./matchHistory";
import { launchers, placeById } from "./locations";
import type { ShotCommand } from "./room";
import { hashSeed } from "./seededRandom";

export const recapVersion = "4";
const longRouteRecapVersion = "5";
const routeRecapVersion = "3";
const aimRecapVersion = "2";
const legacyRecapVersion = "1";
const maxRounds = 10;
const maxNameLength = 24;
const maxTolerance = 5;

/** One round of a recap; `launch` is absent for a turn that passed with no shot. */
export interface RecapShot {
  targetId: string;
  originId: string;
  launch?: Omit<ShotCommand, "originId">;
}

export interface Recap {
  name: string;
  /** Aim tolerance in degrees the game was played with. */
  tolerance: number;
  scoringRule?: ScoringRule | undefined;
  shots: RecapShot[];
  /** Shared by the address author, not a verified score or competition result. */
  sharedScores?: { total: number; rounds: readonly number[] };
  /** The daily challenge this claims to be; the page checks the claim against the shots. */
  daily?: { date: string; number: number };
  /** Fingerprint of the places' coordinates when the recap was made. */
  checksum: string;
}

/** Only bundled places can be named in a recap, never a measured or custom position. */
export function shareablePlace(id: string): boolean {
  return placeById(id) !== undefined || featuredOrigin(id) !== undefined;
}

function pointOf(id: string): string {
  const place = placeById(id) ?? featuredOrigin(id);
  return place ? [id, place.point.latitudeDeg, place.point.longitudeDeg].map(String).join(":") : id;
}

/** A fingerprint of the places a recap names, to notice when the catalog has since changed. */
export function placesChecksum(shots: readonly RecapShot[]): string {
  const ids = [...new Set(shots.flatMap(({ targetId, originId }) => [targetId, originId]))];
  return formatSeed(hashSeed(ids.map(pointOf).join(";")));
}

/** A name safe to show: one line, no control characters, at most 24 characters. */
export function cleanName(name: string): string {
  const text = Array.from(name)
    .map((char) => (char.charCodeAt(0) < 32 ? " " : char))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(text).slice(0, maxNameLength).join("") || "A gopher";
}

function encodeShot({ targetId, originId, launch }: RecapShot): string {
  const head = `${targetId}_${originId}_`;
  if (!launch) return head + "-";
  const { launcherId, azimuthDeg, elevationDeg, power } = launch;
  return head + [launcherId, azimuthDeg, elevationDeg, power].map(String).join("_");
}

/** The query string (no `?`) for a recap. */
export function encodeRecap(recap: Recap): string {
  const params = new URLSearchParams({
    v: recapVersionFor(recap.scoringRule),
    n: recap.name,
  });
  params.set("t", recap.tolerance.toString());
  if (recap.daily) {
    params.set("d", recap.daily.date);
    params.set("c", recap.daily.number.toString());
  }
  params.set("k", recap.checksum);
  params.set("s", recap.shots.map(encodeShot).join("~"));
  const scores = recap.sharedScores;
  if (scores) params.set("p", [scores.total, ...scores.rounds].join("."));
  return params.toString();
}

/** `<base>recap?...` */
export function recapPath(base: string, recap: Recap): string {
  return `${base}recap?${encodeRecap(recap)}`;
}

function numberOf(text: string | null | undefined): number | undefined {
  const value = !text ? Number.NaN : Number(text);
  return Number.isFinite(value) ? value : undefined;
}

function decodeLaunch(fields: readonly string[]): RecapShot["launch"] | null {
  const [launcherId, azimuth, elevation, power] = fields;
  const azimuthDeg = numberOf(azimuth);
  const elevationDeg = numberOf(elevation);
  const powerValue = numberOf(power);
  const valid =
    launchers.some(({ id }) => id === launcherId) &&
    azimuthDeg !== undefined &&
    elevationDeg !== undefined &&
    Math.abs(elevationDeg) <= 90 &&
    powerValue !== undefined &&
    powerValue >= 0 &&
    powerValue <= 1;
  return valid
    ? { launcherId: launcherId ?? "", azimuthDeg, elevationDeg, power: powerValue }
    : null;
}

function decodeShot(token: string): RecapShot | undefined {
  const [targetId = "", originId = "", ...rest] = token.split("_");
  if (!shareablePlace(targetId) || !shareablePlace(originId)) return undefined;
  if (rest.length === 1 && rest[0] === "-") return { targetId, originId };
  const launch = rest.length === 4 ? decodeLaunch(rest) : null;
  return launch ? { targetId, originId, launch } : undefined;
}

/** The claimed daily: `null` when present but malformed, `undefined` when there is none. */
function decodeDaily(params: URLSearchParams): Recap["daily"] | null {
  const date = params.get("d");
  const number = params.get("c");
  if (date === null && number === null) return undefined;
  const parsed = Number(number);
  return validDate(date) && validDailyNumber(parsed) ? { date, number: parsed } : null;
}

function recapVersionFor(rule: ScoringRule | undefined): string {
  if (rule === longRouteScoringRule) return longRouteRecapVersion;
  if (rule === landingScoringRule) return recapVersion;
  if (rule === routeAimScoringRule) return routeRecapVersion;
  return rule === aimScoringRule ? aimRecapVersion : legacyRecapVersion;
}

function scoringRuleFor(version: string | null): ScoringRule | undefined {
  if (version === longRouteRecapVersion) return longRouteScoringRule;
  if (version === recapVersion) return landingScoringRule;
  if (version === routeRecapVersion) return routeAimScoringRule;
  return version === aimRecapVersion ? aimScoringRule : undefined;
}

function validHeader(params: URLSearchParams, tolerance: number | undefined): tolerance is number {
  return (
    [
      longRouteRecapVersion,
      recapVersion,
      routeRecapVersion,
      aimRecapVersion,
      legacyRecapVersion,
    ].some((version) => params.get("v") === version) &&
    tolerance !== undefined &&
    tolerance >= 0 &&
    tolerance <= maxTolerance &&
    parseSeed(params.get("k")) !== undefined
  );
}

function decodeShots(text: string | null): RecapShot[] | undefined {
  const tokens = (text ?? "").split("~");
  const shots = tokens.map(decodeShot).filter((shot) => shot !== undefined);
  return shots.length === tokens.length && tokens.length <= maxRounds ? shots : undefined;
}

/** A public display score can include unlimited appeal points, within numeric precision. */
export function validSharedScore(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Decode strict unsigned decimal notation without loss of precision. */
export function parseSharedScore(text: string | null | undefined): number | undefined {
  if (!text || !/^\d{1,16}$/u.test(text)) return undefined;
  const score = Number(text);
  return validSharedScore(score) ? score : undefined;
}

function decodeSharedScores(params: URLSearchParams, rounds: number): Recap["sharedScores"] | null {
  const parts = params.getAll("p");
  if (parts.length === 0) return undefined;
  const text = parts[0];
  if (parts.length !== 1 || !text || text.length > (maxRounds + 1) * 17) return null;
  const parsed = text.split(".").map(parseSharedScore);
  const [total, ...scores] = parsed;
  if (total === undefined || scores.length !== rounds || !scores.every(validSharedScore))
    return null;
  return { total, rounds: scores };
}

/** The recap an address carries, or undefined when any part of it is missing or invalid. */
export function decodeRecap(params: URLSearchParams): Recap | undefined {
  const tolerance = numberOf(params.get("t"));
  const checksum = params.get("k");
  const daily = decodeDaily(params);
  const shots = decodeShots(params.get("s"));
  if (!validHeader(params, tolerance) || checksum === null || daily === null || !shots)
    return undefined;
  const sharedScores = decodeSharedScores(params, shots.length);
  if (sharedScores === null) return undefined;
  const scoringRule = scoringRuleFor(params.get("v"));
  return {
    name: cleanName(params.get("n") ?? ""),
    tolerance,
    ...(scoringRule && { scoringRule }),
    shots,
    ...(daily && { daily }),
    ...(sharedScores && { sharedScores }),
    checksum,
  };
}

function makeSharedScores(
  total: number | undefined,
  rows: readonly ArchivedShot[],
): Recap["sharedScores"] | null {
  if (total === undefined) return undefined;
  const rounds = rows.map(({ score }) => score);
  return validSharedScore(total) && rounds.every(validSharedScore) ? { total, rounds } : null;
}

/**
 * The recap of one player's finished match, or undefined when it cannot be shared: a round is
 * missing, or a shot started from a measured or custom position rather than a bundled place.
 */
export function recapFromShots(input: {
  name: string;
  tolerance: number;
  rounds: number;
  shots: readonly ArchivedShot[];
  officialTotal?: number | undefined;
  scoringRule?: ScoringRule | undefined;
  daily?: Recap["daily"];
}): Recap | undefined {
  const byRound = [...input.shots].sort((a, b) => a.round - b.round);
  const whole =
    byRound.length === input.rounds && byRound.every(({ round }, index) => round === index + 1);
  const shots = byRound.map(({ targetId, originId, launch }): RecapShot => {
    const base = { targetId, originId };
    if (!launch) return base;
    const { launcherId, azimuthDeg, elevationDeg, power } = launch;
    return { ...base, launch: { launcherId, azimuthDeg, elevationDeg, power } };
  });
  const bundled = byRound.every(
    (s) => !s.publicShot && shareablePlace(s.targetId) && shareablePlace(s.originId),
  );
  if (!whole || !bundled || shots.length === 0 || shots.length > maxRounds) return undefined;
  const sharedScores = makeSharedScores(input.officialTotal, byRound);
  if (sharedScores === null) return undefined;
  return {
    name: cleanName(input.name),
    tolerance: input.tolerance,
    ...(input.scoringRule && { scoringRule: input.scoringRule }),
    shots,
    ...(input.daily && { daily: input.daily }),
    checksum: placesChecksum(shots),
    ...(sharedScores && { sharedScores }),
  };
}
