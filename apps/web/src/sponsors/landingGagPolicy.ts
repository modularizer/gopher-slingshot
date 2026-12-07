/** Pin approved cut durations separately from their optional models and animation code. */
import type { WildTerrain } from "../gopher/wildLandingTerrain";
export const landingGagSeconds = { volcano: 7.4, anthill: 6.55, "ski-school": 6.7 } as const;
export type LandingCutId = keyof typeof landingGagSeconds;
export const rescueGagSeconds = { "ufo-rescue": 5.45, blackberry: 9.45 } as const;
export type RescueGagId = keyof typeof rescueGagSeconds;
export const landingCutLeadSeconds = 1;

export function allowedLandingGags(
  terrain: WildTerrain | undefined,
): readonly (LandingCutId | RescueGagId)[] {
  switch (terrain) {
    case "ocean":
      return ["ufo-rescue"];
    case "forest":
      return ["anthill", "blackberry"];
    case "snow":
      return ["ski-school"];
    default:
      return [];
  }
}

export function landingCutId(cameo?: string): LandingCutId | undefined {
  if (cameo === "volcano" || cameo === "anthill" || cameo === "ski-school") return cameo;
  return undefined;
}
export function rescueGagId(cameo?: string): RescueGagId | undefined {
  if (cameo === "ufo-rescue" || cameo === "blackberry") return cameo;
  return undefined;
}
