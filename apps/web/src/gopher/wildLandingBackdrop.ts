/** Representative fallback art is separate from geographically matched photography. */
import { gameStageAsset } from "./stageAssets";
import type { WildTerrain } from "./wildLandingTerrain";

export interface WildLandingBackdrop {
  href: string;
  label: string;
  terrain: WildTerrain;
  /** North column for the representative film camera, not a geographic fix. */
  northU?: number;
}

const labels: Record<WildTerrain, string> = {
  ocean: "Rough seas",
  forest: "Forest",
  dry: "Bare ground",
  open: "Open country",
  mountain: "Rocky mountains",
  snow: "Snow and ice",
};

/** Retain the shot's own error bound, but never stage a distant city as if it were wilderness. */
export function nearbyLandingRadius(radius: number, terrain?: WildTerrain): number {
  return terrain ? Math.min(850, radius) : radius;
}

export function wildLandingBackdrop(terrain: WildTerrain): WildLandingBackdrop {
  const file = terrain === "ocean" ? "ocean-rough" : terrain;
  return {
    terrain,
    label: labels[terrain],
    href: gameStageAsset("landing-scenes/" + file + ".webp"),
    // Face the seaward breaking-surf sector of the real Seal Point photo.
    ...(terrain === "ocean" ? { northU: 0.94 } : {}),
  };
}
