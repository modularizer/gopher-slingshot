/** Deterministic replay pacing. A gag only changes what is shown, never how a shot scores. */
import { seededShuffle } from "../seededRandom";
import { AIR_CAMEOS, isAirCameo, pocketMapCameo, type ApexCameoId } from "./apex/apexGagTiming";
import type { OceanCameo } from "../gopher/oceanRescue";
import type { WildTerrain } from "../gopher/wildLandingTerrain";
import { allowedLandingGags, type LandingCutId, type RescueGagId } from "./landingGagPolicy";

export const tunnelCameos = ["tunnel-work-crew", "tunnel-wrong-turn"] as const;
export const journeyTunnelCameos = [...tunnelCameos, "tunnel-minecart"] as const;
export type TunnelCameo = (typeof journeyTunnelCameos)[number];
export type ReplayCameo =
  ApexCameoId | OceanCameo | "mint" | LandingCutId | RescueGagId | TunnelCameo;

export function tunnelCameoOf(id: ReplayCameo | undefined): TunnelCameo | undefined {
  return journeyTunnelCameos.find((cameo) => cameo === id);
}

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
  const replacement = allowedLandingGags(terrain);
  if (terrain === "ocean")
    return ["sandwich", "rind", ...replacement, ...(mode === "flight" ? AIR_CAMEOS : tunnelCameos)];
  if (mode === "tunnel") return ["mint", ...replacement, ...tunnelCameos];
  return ["burrow", "fizz", ...AIR_CAMEOS, ...replacement];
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
  return cameo &&
    (cameo === "burrow" || cameo === "fizz" || cameo === pocketMapCameo || isAirCameo(cameo))
    ? cameo
    : undefined;
}

export function oceanCameoOf(cameo: ReplayCameo | undefined): OceanCameo | undefined {
  return cameo === "sandwich" || cameo === "rind" ? cameo : undefined;
}

export type JourneyCameo = ApexCameoId | TunnelCameo;
export type ReplayCameoLane = "primary" | "journey";

export function journeyCameoOf(id: ReplayCameo | undefined): JourneyCameo | undefined {
  return apexCameoOf(id) ?? tunnelCameoOf(id);
}

/** Give the journey its own slots. It never consumes an existing landing draw. */
export function journeyRounds(rounds: number, seed: number): number[] {
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 10) return [];
  const all = Array.from({ length: rounds }, (_, index) => index);
  return seededShuffle(all, seed ^ 0x1bd83133)
    .slice(0, Math.round((4 * rounds) / 5))
    .sort((a, b) => a - b);
}
