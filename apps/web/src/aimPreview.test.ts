/** Regression tests for the exact pre-flight range preview. */
import { describe, expect, it } from "vitest";
import { createTerrainGrid, simulatePhysicalShot, surfaceDistanceMeters } from "@gopher/engine";
import type { PhysicalLaunch, ShotEnvironment } from "@gopher/engine";
import { previewAim } from "./aimPreview";

const origin = { latitudeDeg: 0, longitudeDeg: 0, heightMeters: 0 };
const globalFlatTerrain = createTerrainGrid({
  id: "preview-flat",
  version: "1",
  northLatitudeDeg: 90,
  southLatitudeDeg: -90,
  westLongitudeDeg: -180,
  eastLongitudeDeg: 180,
  columns: 3,
  rows: 3,
  elevationsMeters: new Int16Array(9).fill(1000),
});
const environment: ShotEnvironment = { terrain: globalFlatTerrain };
const launcher = { maxSpeed: 500, range: 25_000_000, ballisticCoefficient: 5000 };

function rawLaunch(elevationDeg: number, power: number): PhysicalLaunch {
  return {
    azimuthDeg: 90,
    elevationDeg,
    power,
    maxSpeedMetersPerSecond: launcher.maxSpeed,
    maxTunnelMeters: launcher.range,
    aerodynamics: { ballisticCoefficientKgPerM2: launcher.ballisticCoefficient },
  };
}

describe("aim preview", () => {
  it("uses the exact raw impact and surface range", () => {
    const preview = previewAim(origin, launcher, 90, 30, 60, environment);
    const raw = simulatePhysicalShot(origin, origin, rawLaunch(30, 0.6), environment);
    expect(preview.status).toBe(raw.status);
    expect(preview.mode).toBe("flight");
    expect(preview.impactSurface).toBe(raw.impact?.surface);
    expect(preview.rangeMeters).not.toBeNull();
    expect(preview.travelMeters).toBeGreaterThan(0);
    if (raw.impact && preview.rangeMeters !== null) {
      // Distance flown along the ground matches the straight surface separation on a short shot.
      const straight = surfaceDistanceMeters(raw.start, raw.impact.position);
      expect(Math.abs(preview.rangeMeters - straight) / straight).toBeLessThan(0.005);
      expect(preview.travelMeters).toBeGreaterThan(preview.rangeMeters);
    }
  });

  it("reports tunnel distance without inventing a surface impact", () => {
    const preview = previewAim(
      origin,
      { maxSpeed: 100, range: 1000, ballisticCoefficient: 5000 },
      90,
      -90,
      50,
      environment,
    );
    expect(preview.mode).toBe("tunnel");
    expect(preview.status).toBe("underground");
    expect(preview.rangeMeters).toBeNull();
    expect(preview.impactSurface).toBeNull();
    expect(preview.travelMeters).toBeCloseTo(500, 3);
  });

  it("reports a real tunnel exit and a bounded zero-power outcome", () => {
    const exiting = previewAim(origin, launcher, 90, -90, 100, environment);
    expect(exiting.mode).toBe("tunnel");
    expect(exiting.status).toBe("landed");
    expect(exiting.rangeMeters).toBeGreaterThan(10_000_000);
    expect(exiting.travelMeters).toBeGreaterThan(10_000_000);
    const idle = previewAim(origin, launcher, 90, 30, 0, environment);
    expect(idle.status).toBe("no-shot");
    expect(idle.rangeMeters).toBeNull();
    expect(idle.travelMeters).toBe(0);
  });
});
