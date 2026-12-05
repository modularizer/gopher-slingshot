/** Classifies the scenery around a scored landing without changing the shot or requesting a map. */
import type { GeoPoint } from "@gopher/engine";
import { wildLandCover } from "./wildLandCover.generated";

export type WildTerrain = "ocean" | "forest" | "dry" | "open" | "mountain" | "snow";

function sampledCover(latitude: number, longitude: number): string | undefined {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
  const lon = ((((longitude + 180) % 360) + 360) % 360) - 180;
  const row = wildLandCover[Math.max(0, Math.min(359, Math.floor((90 - latitude) * 2)))];
  if (!row) return;
  const column = Math.floor((lon + 180) * 2);
  let index = 0;
  for (const run of row.matchAll(/(\d+)([a-z])/g)) {
    index += Number(run[1]);
    if (index > column) return run[2];
  }
  return undefined;
}

/** MODIS water never follows from ellipsoid contact alone: inland lowlands can use it too. */
export function wildLandingTerrain(
  point: GeoPoint,
  surface?: "terrain" | "ellipsoid",
): WildTerrain {
  const cover = sampledCover(point.latitudeDeg, point.longitudeDeg);
  if (cover === "w" && surface !== "terrain" && point.heightMeters < 50) return "ocean";
  if (cover === "s") return "snow";
  if (point.heightMeters >= 2250) return "mountain";
  if (cover === "f") return "forest";
  return cover === "d" ? "dry" : "open";
}
