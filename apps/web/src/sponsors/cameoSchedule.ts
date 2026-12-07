/** Deterministic replay pacing. A gag only changes what is shown, never how a shot scores. */
import { seededShuffle } from "../seededRandom";
import { AIR_CAMEOS, isAirCameo, type ApexCameoId } from "./apex/apexGagTiming";
import type { OceanCameo } from "../gopher/oceanRescue";
import type { WildTerrain } from "../gopher/wildLandingTerrain";
import { allowedLandingGags, type LandingCutId, type RescueGagId } from "./landingGagPolicy";

export type ReplayCameo = ApexCameoId | OceanCameo | "mint" | LandingCutId | RescueGagId;

export function cameoRounds(rounds: number, seed: number): number[] {
  if (!Number.isInteger(rounds) || rounds < 2 || rounds > 10) return [];
  const count = Math.round((3 * rounds) / 5);
  // Keep the first shot clean. Spread the gag slots in short groups between breaks.
  const groups = rounds - count;
  const groupIds = Array.from({ length: groups }, (_, index) => index);
  const longer = seededShuffle(groupIds, seed ^ 0x39a2aade).slice(0, count % groups);
  const selected: number[] = [];
  let start = 1;
  for (const group of groupIds) {
    const length = Math.floor(count / groups) + Number(longer.includes(group));
    for (let i = 0; i < length; i++) selected.push(start + i);
    start += length + 1;
  }
  return selected;
}

/** Supply only effects the renderer can actually play in this scene. */
export function availableReplayCameos(
  mode: "flight" | "tunnel",
  terrain: WildTerrain | undefined,
): readonly ReplayCameo[] {
  const replacement = mode === "flight" ? allowedLandingGags(terrain) : [];
  if (terrain === "ocean")
    return ["sandwich", "rind", ...replacement, ...(mode === "flight" ? AIR_CAMEOS : [])];
  return mode === "flight" ? ["burrow", "fizz", ...AIR_CAMEOS, ...replacement] : ["mint"];
}

export function cameoForReplay<T extends string>(
  round: number,
  rounds: number,
  seed: number,
  eligible: readonly T[],
  used: readonly string[],
): T | undefined {
  if (!cameoRounds(rounds, seed).includes(round)) return undefined;
  return seededShuffle(eligible, seed ^ 0x48eb9153 ^ round).find((id) => !used.includes(id));
}

export function apexCameoOf(cameo: ReplayCameo | undefined): ApexCameoId | undefined {
  return cameo && (cameo === "burrow" || cameo === "fizz" || isAirCameo(cameo)) ? cameo : undefined;
}

export function oceanCameoOf(cameo: ReplayCameo | undefined): OceanCameo | undefined {
  return cameo === "sandwich" || cameo === "rind" ? cameo : undefined;
}
