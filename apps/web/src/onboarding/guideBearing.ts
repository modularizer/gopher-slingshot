/** Compute the tutorial's true heading with the same Earth geometry as the game. */
import { aimAt } from "@gopher/engine";

export function exampleHeading(south: boolean, west = false): number {
  const latitudeDeg = south ? -45 : 45;
  const from = { latitudeDeg, longitudeDeg: west ? -60 : -120, heightMeters: 0 };
  const to = { latitudeDeg, longitudeDeg: west ? -120 : -60, heightMeters: 0 };
  return Math.round(aimAt(from, to).azimuthDeg);
}
