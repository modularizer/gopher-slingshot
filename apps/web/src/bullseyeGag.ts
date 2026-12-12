/** A local result joke for an unusually bad but successfully completed shot. */
import { surfaceDistanceMeters, type GeoPoint, type PhysicalResult } from "@gopher/engine";
import type { RoomState } from "./room";
import { hashSeed } from "./seededRandom";

const mile = 1609.344;
const seenKey = "gopher-bullseye-gag-v1";
const seenLimit = 32;
const inThisPage = new Set<string>();

export interface BullseyeGag {
  key: string;
  missMeters: number;
}

function qualify(state: RoomState, id: string, raw: PhysicalResult) {
  if (state.phase !== "reveal" || raw.status !== "landed" || !raw.landing) return;
  const score = state.results.find((shot) => shot.playerId === id);
  if (score?.status !== "landed") return;
  if (!state.players.some((player) => player.id === id && !player.spectator)) return;
  return score;
}

function matchOf(state: RoomState): string | undefined {
  if (state.matchId) return state.matchId;
  if (state.matchSerial === undefined) return undefined;
  return JSON.stringify([state.code, state.matchSerial, state.matchSeed]);
}

function missShare(raw: number | null, reported: number | null, starting: number): number {
  if (raw === null || reported === null || !Number.isFinite(raw) || !Number.isFinite(reported))
    return 0;
  if (!Number.isFinite(starting) || starting < 1) return 0;
  return Math.min(raw, reported) / starting;
}

export function bullseyeChance(missFraction: number): number {
  if (missFraction > 0.9) return 1;
  if (missFraction > 0.8) return 1 / 2;
  if (missFraction > 0.7) return 1 / 3;
  if (missFraction > 0.6) return 1 / 5;
  if (missFraction > 0.5) return 1 / 10;
  return 0;
}

/** The same per-player/match/round draw applies across all miss tiers. */
export function selectsBullseye(key: string, round: number, missFraction: number): boolean {
  const chance = bullseyeChance(missFraction);
  if (chance === 0 || chance === 1) return chance === 1;
  const draw = hashSeed(JSON.stringify(["bullseye-v1", key, round])) / 0x1_0000_0000;
  return draw < chance;
}

export function roundBullseyeGag(
  state: RoomState,
  localId: string | undefined,
  raw: PhysicalResult | undefined,
  origin: GeoPoint,
  target: GeoPoint,
): BullseyeGag | undefined {
  if (!localId || !raw) return;
  const score = qualify(state, localId, raw);
  const match = matchOf(state);
  if (!score || score.missMeters === null || !match) return;
  const fraction = missShare(
    raw.missMeters,
    score.missMeters,
    surfaceDistanceMeters(origin, target),
  );
  const key = JSON.stringify([match, localId]);
  if (!selectsBullseye(key, state.round, fraction)) return;
  return { key, missMeters: score.missMeters };
}

/** Claim on the real display beat. The bounded session record survives replay/remount and reload. */
export function claimBullseye(key: string, store?: Pick<Storage, "getItem" | "setItem">): boolean {
  if (inThisPage.has(key)) return false;
  try {
    const storage = store ?? globalThis.sessionStorage;
    const raw: unknown = JSON.parse(storage.getItem(seenKey) ?? "[]");
    const saved = Array.isArray(raw)
      ? raw.filter((id): id is string => typeof id === "string").slice(-seenLimit)
      : [];
    if (saved.includes(key)) return false;
    storage.setItem(seenKey, JSON.stringify([...saved.slice(1 - seenLimit), key]));
  } catch {
    // Playback still works on private/non-persistent storage.
  }
  inThisPage.add(key);
  if (inThisPage.size > seenLimit) {
    const oldest = inThisPage.values().next().value;
    if (oldest !== undefined) inThisPage.delete(oldest);
  }
  return true;
}

export function bullseyeMissLine(meters: number): string {
  return `Missed by ${(meters / mile).toLocaleString(undefined, { maximumFractionDigits: 1 })} mi`;
}
