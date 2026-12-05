/** Representative fallback art is separate from geographically matched photography. */
import type { GeoPoint } from "@gopher/engine";
import { gameStageAsset } from "./stageAssets";
import type { WildTerrain } from "./wildLandingTerrain";

export interface WildLandingBackdrop {
  href: string;
  label: string;
  terrain: WildTerrain;
}

const labels: Record<WildTerrain, string> = {
  ocean: "Open water",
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

export function wildLandingBackdrop(terrain: WildTerrain, point: GeoPoint): WildLandingBackdrop {
  const region =
    Math.floor((point.latitudeDeg + 90) / 8) + Math.floor((point.longitudeDeg + 180) / 8);
  const file = terrain === "ocean" && region % 2 === 0 ? "ocean-overcast" : terrain;
  return {
    terrain,
    label: labels[terrain],
    href: gameStageAsset("landing-scenes/" + file + ".webp"),
  };
}
