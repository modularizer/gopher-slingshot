/** Sparse, deterministic cameos. The scheduler consumes presentation data, never scoring. */
import { seededShuffle } from "../seededRandom";
import type { ApexCameoId } from "./apex/apexGagTiming";
import type { OceanCameo } from "../gopher/oceanRescue";
import type { WildTerrain } from "../gopher/wildLandingTerrain";

export type ReplayCameo = ApexCameoId | OceanCameo | "mint";

export function cameoRounds(rounds: number, seed: number): number[] {
  if (!Number.isInteger(rounds) || rounds < 2) return [];
  const count = Math.round((2 * rounds) / 5);
  // Give most matches a clean opening. Compress out one clean round between
  // selected rounds, pick on that smaller grid, then put the gaps back in.
  const first = rounds >= 3 ? 1 : 0;
  const available = Array.from({ length: rounds - first - count + 1 }, (_, i) => i);
  return seededShuffle(available, seed ^ 0x39a2aade)
    .slice(0, count)
    .sort((a, b) => a - b)
    .map((slot, i) => first + slot + i);
}

export function cameoForReplay(
  round: number,
  rounds: number,
  seed: number,
  mode: "flight" | "tunnel",
  terrain: WildTerrain | undefined,
): ReplayCameo | undefined {
  const slot = cameoRounds(rounds, seed).indexOf(round);
  if (slot < 0) return undefined;
  const alternate = ((seed + slot) & 1) !== 0;
  if (terrain === "ocean") return alternate ? "rind" : "sandwich";
  if (mode === "flight") return alternate ? "fizz" : "burrow";
  return "mint";
}

export function apexCameoOf(cameo: ReplayCameo | undefined): ApexCameoId | undefined {
  return cameo === "burrow" || cameo === "fizz" ? cameo : undefined;
}

export function oceanCameoOf(cameo: ReplayCameo | undefined): OceanCameo | undefined {
  return cameo === "sandwich" || cameo === "rind" ? cameo : undefined;
}
