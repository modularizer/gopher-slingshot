/** Verify the bundled offline relief grids contain the advertised real terrain features. */
import { describe, expect, it } from "vitest";
import { simulatePhysicalShot } from "@gopher/engine";
import { TERRAIN_ATTRIBUTION, terrainProvider, shotEnvironment } from "./terrain";

describe("bundled terrain", () => {
  it("covers the globe and exposes real mountain relief", () => {
    expect(terrainProvider.contains(0, 0)).toBe(true);
    expect(terrainProvider.contains(90, 180)).toBe(true);
    expect(terrainProvider.maxElevationMeters).toBeGreaterThan(7000);
    expect(terrainProvider.elevationMetersAt(27.9881, 86.925)).toBeGreaterThan(7000);
    expect(TERRAIN_ATTRIBUTION).toContain("ETOPO1");
  });

  it("lands a real shot on Mount Everest terrain instead of the ellipsoid", () => {
    const everest = { latitudeDeg: 27.9881, longitudeDeg: 86.925, heightMeters: 0 };
    const opposite = { latitudeDeg: -27.9881, longitudeDeg: -93.075, heightMeters: 0 };
    const result = simulatePhysicalShot(
      everest,
      opposite,
      {
        azimuthDeg: 0,
        elevationDeg: 80,
        power: 1,
        maxSpeedMetersPerSecond: 100,
        maxTunnelMeters: 25_000_000,
        aerodynamics: { ballisticCoefficientKgPerM2: 5000 },
      },
      { terrain: terrainProvider },
    );
    expect(result.start.heightMeters).toBeGreaterThan(5000);
    expect(result.status).toBe("landed");
    expect(result.impact?.surface).toBe("terrain");
    expect(result.impact?.surfaceElevationMeters).toBeGreaterThan(5000);
  });

  it("contains a high-resolution Grand Canyon patch with real relief variation", () => {
    let min = Infinity;
    let max = -Infinity;
    for (let latitude = 35.5; latitude <= 36; latitude += 0.02) {
      for (let longitude = -112.5; longitude <= -112; longitude += 0.02) {
        const elevation = terrainProvider.elevationMetersAt(latitude, longitude);
        min = Math.min(min, elevation);
        max = Math.max(max, elevation);
      }
    }
    expect(max - min).toBeGreaterThan(500);
    expect(shotEnvironment.terrain).toBe(terrainProvider);
  });
});
