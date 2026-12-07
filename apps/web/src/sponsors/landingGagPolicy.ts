/** Pin approved cut durations separately from their optional models and animation code. */
import type { WildTerrain } from "../gopher/wildLandingTerrain";
export const landingGagSeconds = {
  volcano: 7.4,
  anthill: 6.55,
  "ski-school": 6.7,
  "whale-express": 10.72,
  "yellow-submarine": 9.08,
} as const;
export type LandingCutId = keyof typeof landingGagSeconds;
export const rescueGagSeconds = { "ufo-rescue": 5.45, blackberry: 9.45 } as const;
export type RescueGagId = keyof typeof rescueGagSeconds;
export function isScoredOceanCut(cut: LandingCutId | undefined): boolean {
  return cut === "whale-express" || cut === "yellow-submarine";
}

export function landingCutLeadSeconds(cut: LandingCutId): number {
  // Keep the normal, scored splash before entering the underwater sequence.
  return isScoredOceanCut(cut) ? -0.36 : 1;
}

export function allowedLandingGags(
  terrain: WildTerrain | undefined,
): readonly (LandingCutId | RescueGagId)[] {
  switch (terrain) {
    case "ocean":
      return ["ufo-rescue", "whale-express", "yellow-submarine"];
    case "forest":
      return ["anthill", "blackberry"];
    case "snow":
      return ["ski-school"];
    default:
      return [];
  }
}

export function landingCutId(cameo?: string): LandingCutId | undefined {
  return Object.keys(landingGagSeconds).find((id): id is LandingCutId => id === cameo);
}
export function rescueGagId(cameo?: string): RescueGagId | undefined {
  if (cameo === "ufo-rescue" || cameo === "blackberry") return cameo;
  return undefined;
}
