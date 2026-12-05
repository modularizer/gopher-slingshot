/** Pre-flight range/status from the exact raw shot model, with no target or scoring input. */
import { simulatePhysicalShot, toEcef } from "@gopher/engine";
import type { GeoPoint, PhysicalResult, ShotEnvironment } from "@gopher/engine";
import { shotEnvironment } from "./terrain";

/** Structural launcher settings needed to resolve a shot, independent of catalog identity. */
export interface PreviewLauncher {
  maxSpeed: number;
  range: number;
  ballisticCoefficient: number;
}

/** Derived preview data; no landing is invented when the shot has no surface impact. */
export interface AimRangePreview {
  status: PhysicalResult["status"];
  mode: PhysicalResult["mode"];
  /**
   * Distance flown along the ground at a real impact, in meters; null without an impact. This
   * is the slingshot's range: it can exceed half the Earth's circumference when a shot wraps.
   */
  rangeMeters: number | null;
  /** Actual distance represented by the sampled 3D path, in meters. */
  travelMeters: number;
  impactSurface: "terrain" | "ellipsoid" | null;
}

const earthRadiusMeters = 6_371_000;

/** Distance flown along the ground track, so a shot that wraps past the far side keeps counting. */
export function groundTrackMeters(trajectory: PhysicalResult["trajectory"]): number {
  let angle = 0;
  let previous = trajectory[0] ? toEcef(trajectory[0].position) : undefined;
  for (const sample of trajectory.slice(1)) {
    const current = toEcef(sample.position);
    if (previous) {
      const dot = previous[0] * current[0] + previous[1] * current[1] + previous[2] * current[2];
      const cross = Math.hypot(
        previous[1] * current[2] - previous[2] * current[1],
        previous[2] * current[0] - previous[0] * current[2],
        previous[0] * current[1] - previous[1] * current[0],
      );
      angle += Math.atan2(cross, dot);
    }
    previous = current;
  }
  return angle * earthRadiusMeters;
}

function pathLengthMeters(trajectory: PhysicalResult["trajectory"]): number {
  let total = 0;
  for (let index = 1; index < trajectory.length; index++) {
    const previous = trajectory[index - 1];
    const current = trajectory[index];
    if (!previous || !current) continue;
    const a = toEcef(previous.position);
    const b = toEcef(current.position);
    total += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return total;
}

/**
 * Run the raw physical shot without using the target for anything.
 * The origin is passed only as a placeholder target; flight physics never reads it.
 */
export function simulateAim(
  origin: GeoPoint,
  launcher: PreviewLauncher,
  azimuthDeg: number,
  elevationDeg: number,
  powerPercent: number,
  environment: ShotEnvironment = shotEnvironment,
  completeTunnel = false,
): PhysicalResult {
  return simulatePhysicalShot(
    origin,
    origin,
    {
      azimuthDeg,
      elevationDeg,
      power: powerPercent / 100,
      maxSpeedMetersPerSecond: launcher.maxSpeed,
      maxTunnelMeters: launcher.range,
      completeTunnel,
      aerodynamics: {
        ballisticCoefficientKgPerM2: launcher.ballisticCoefficient,
      },
    },
    environment,
  );
}

export function previewAim(
  origin: GeoPoint,
  launcher: PreviewLauncher,
  azimuthDeg: number,
  elevationDeg: number,
  powerPercent: number,
  environment: ShotEnvironment = shotEnvironment,
  completeTunnel = false,
): AimRangePreview {
  const result = simulateAim(
    origin,
    launcher,
    azimuthDeg,
    elevationDeg,
    powerPercent,
    environment,
    completeTunnel,
  );
  return {
    status: result.status,
    mode: result.mode,
    rangeMeters: result.impact ? groundTrackMeters(result.trajectory) : null,
    travelMeters: pathLengthMeters(result.trajectory),
    impactSurface: result.impact?.surface ?? null,
  };
}
