/** Regression tests for temporal trajectories, drag, wind and terrain-aware impacts. */
import { describe, expect, it } from "vitest";
import {
  constantWindEcef,
  createCompositeTerrain,
  createTerrainGrid,
  groundElevationMeters,
  interpolateTrajectoryState,
  sampleTrajectory,
  simulatePhysicalShot,
  simulateWithTolerance,
  standardAtmosphere,
  stillAir,
  surfaceDistanceMeters,
  trajectoryEndTime,
  vacuumAtmosphere,
  validateTrajectory,
} from "./index";
import type { CartesianTrajectoryState } from "./index";
import type { PhysicalLaunch, TerrainProvider } from "./index";

const equator = { latitudeDeg: 0, longitudeDeg: 0, heightMeters: 0 };
const opposite = { latitudeDeg: 0, longitudeDeg: 180, heightMeters: 0 };
const nyc = { latitudeDeg: 40.7128, longitudeDeg: -74.006, heightMeters: 0 };
const london = { latitudeDeg: 51.5074, longitudeDeg: -0.1278, heightMeters: 0 };
const shot: PhysicalLaunch = {
  azimuthDeg: 90,
  elevationDeg: -45,
  power: 1,
  maxSpeedMetersPerSecond: 100,
  maxTunnelMeters: 25_000_000,
};

function flatTerrain(heightMeters: number, id = "flat-test"): TerrainProvider {
  return createTerrainGrid({
    id,
    version: "1",
    northLatitudeDeg: 1,
    southLatitudeDeg: -1,
    westLongitudeDeg: -1,
    eastLongitudeDeg: 1,
    columns: 3,
    rows: 3,
    elevationsMeters: new Int16Array(9).fill(heightMeters),
  });
}

function syntheticTerrain(): TerrainProvider {
  return createTerrainGrid({
    id: "synthetic",
    version: "1",
    northLatitudeDeg: 1,
    southLatitudeDeg: -1,
    westLongitudeDeg: -1,
    eastLongitudeDeg: 1,
    columns: 3,
    rows: 3,
    elevationsMeters: new Int16Array([0, 0, 0, 0, 5000, 0, 0, 0, 0]),
  });
}

describe("trajectory interpolation", () => {
  const from: CartesianTrajectoryState = {
    timeSeconds: 0,
    positionEcefMeters: [1, 0, 0],
    velocityEcefMps: [0, 0, 0],
  };
  const to: CartesianTrajectoryState = {
    timeSeconds: 2,
    positionEcefMeters: [3, 0, 0],
    velocityEcefMps: [0, 0, 0],
  };
  it("interpolates endpoints and rejects malformed intervals", () => {
    expect(interpolateTrajectoryState(from, to, 0)).toEqual(from);
    expect(interpolateTrajectoryState(from, to, 1)).toEqual(to);
    expect(interpolateTrajectoryState(from, to, 0.5).positionEcefMeters[0]).toBe(2);
    expect(interpolateTrajectoryState(from, { ...from, timeSeconds: 0 }, 0.5)).toEqual(from);
    expect(() => interpolateTrajectoryState(from, to, 1.1)).toThrow(RangeError);
    expect(() => interpolateTrajectoryState(from, { ...to, timeSeconds: -1 }, 0.5)).toThrow(
      RangeError,
    );
  });
});

describe("WGS84 surface distance", () => {
  it("computes approximate global surface distance on the ellipsoid", () => {
    expect(surfaceDistanceMeters(nyc, london) / 1000).toBeGreaterThan(5500);
    expect(surfaceDistanceMeters(nyc, london) / 1000).toBeLessThan(5650);
    expect(surfaceDistanceMeters(nyc, nyc)).toBe(0);
    expect(surfaceDistanceMeters(equator, opposite)).toBeGreaterThan(19e6);
  });
});

describe("temporal trajectories and impacts", () => {
  it("exits on the antipodal surface with enough tunnel power and a real duration", () => {
    const result = simulatePhysicalShot(equator, opposite, { ...shot, elevationDeg: -90 });
    expect(result.mode).toBe("tunnel");
    expect(result.status).toBe("landed");
    expect(result.trajectory).toHaveLength(81);
    expect(result.durationSeconds).toBeGreaterThan(0);
    expect(result.impact).not.toBeNull();
    expect(result.impact?.surface).toBe("ellipsoid");
    expect(result.impact?.timeSeconds).toBeCloseTo(result.durationSeconds, 8);
    expect(result.landing).not.toBeNull();
    expect(result.missMeters).toBeLessThan(1000);
    expect(result.model.drag).toBe(false);
    const middle = sampleTrajectory(result.trajectory, result.durationSeconds / 2);
    expect(middle.timeSeconds).toBeCloseTo(result.durationSeconds / 2, 8);
    expect(Number.isFinite(middle.velocityEcefMps[0])).toBe(true);
  });

  it("moves the tunnel exit farther along the same bearing when the dig is steeper", () => {
    const run = (elevationDeg: number) =>
      simulatePhysicalShot(equator, opposite, { ...shot, elevationDeg, completeTunnel: true });
    const shallow = run(-20).landing;
    const steep = run(-65).landing;
    expect(shallow?.longitudeDeg).toBeCloseTo(40, 0);
    expect(steep?.longitudeDeg).toBeCloseTo(130, 0);
    expect(shallow?.latitudeDeg).toBeCloseTo(0);
    expect(steep?.latitudeDeg).toBeCloseTo(0);
  });

  it("does not invent a landing when the tunnel stops underground", () => {
    const result = simulatePhysicalShot(equator, opposite, {
      ...shot,
      elevationDeg: -90,
      maxTunnelMeters: 200,
    });
    expect(result.status).toBe("underground");
    expect(result.score).toBe(0);
    expect(result.landing).toBeNull();
    expect(result.impact).toBeNull();
    expect(result.durationSeconds).toBeGreaterThan(0);
    expect(result.trajectory.at(-1)?.timeSeconds).toBeCloseTo(result.durationSeconds, 8);
  });

  it("returns to the ellipsoid with velocity, time and impact diagnostics", () => {
    const result = simulatePhysicalShot(equator, opposite, { ...shot, elevationDeg: 45 });
    expect(result.mode).toBe("flight");
    expect(result.status).toBe("landed");
    expect(result.trajectory.length).toBeGreaterThan(2);
    expect(result.impact).not.toBeNull();
    expect(result.impact?.surface).toBe("ellipsoid");
    expect(result.impact?.speedMetersPerSecond).toBeGreaterThan(0);
    expect(result.impact?.incidenceAngleDegrees).toBeLessThan(0);
    expect(result.durationSeconds).toBeGreaterThan(0);
    expect(result.trajectory.at(-1)?.timeSeconds).toBeCloseTo(result.durationSeconds, 8);
    expect(result.start.heightMeters).toBe(2);
    const first = result.trajectory[0];
    expect(first).toBeDefined();
    if (first) {
      expect(sampleTrajectory(result.trajectory, 0)).toEqual(first);
      expect(sampleTrajectory(result.trajectory, -1)).toEqual(first);
    }
    const state = sampleTrajectory(result.trajectory, result.durationSeconds / 2);
    expect(state.timeSeconds).toBeGreaterThan(0);
    expect(Number.isFinite(state.velocityEcefMps[1])).toBe(true);
    expect(trajectoryEndTime(result.trajectory)).toBe(result.durationSeconds);
  });

  it("rejects invalid launches and malformed trajectories", () => {
    expect(() => simulatePhysicalShot(equator, opposite, { ...shot, power: -1 })).toThrow(
      RangeError,
    );
    expect(() => simulatePhysicalShot(equator, opposite, { ...shot, elevationDeg: 100 })).toThrow(
      RangeError,
    );
    expect(() =>
      simulatePhysicalShot(equator, opposite, { ...shot, maxTunnelMeters: Number.NaN }),
    ).toThrow(RangeError);
    expect(() =>
      simulatePhysicalShot(equator, opposite, {
        ...shot,
        aerodynamics: { ballisticCoefficientKgPerM2: 0 },
      }),
    ).toThrow(RangeError);
    expect(() => {
      validateTrajectory([]);
    }).toThrow(RangeError);
    expect(() => {
      validateTrajectory([
        { timeSeconds: 2, position: equator, velocityEcefMps: [0, 0, 0] },
        { timeSeconds: 1, position: opposite, velocityEcefMps: [0, 0, 0] },
      ]);
    }).toThrow(RangeError);
  });

  it("is deterministic and has a bounded zero-power outcome", () => {
    const a = simulatePhysicalShot(equator, opposite, { ...shot, power: 0 });
    expect(a.status).toBe("no-shot");
    expect(a.score).toBe(0);
    expect(a.trajectory).toHaveLength(1);
    expect(a.durationSeconds).toBe(0);
    const b = simulatePhysicalShot(equator, opposite, shot);
    expect(simulatePhysicalShot(equator, opposite, shot)).toEqual(b);
  });

  it("distinguishes a bounded timeout from true escape", () => {
    const timedOut = simulatePhysicalShot(equator, opposite, {
      ...shot,
      elevationDeg: 90,
      maxSpeedMetersPerSecond: 11000,
    });
    expect(timedOut.status).toBe("timed-out");
    expect(timedOut.impact).toBeNull();
    expect(timedOut.durationSeconds).toBeCloseTo(86400, 0);
    const escaped = simulatePhysicalShot(equator, opposite, {
      ...shot,
      elevationDeg: 90,
      maxSpeedMetersPerSecond: 100000,
    });
    expect(escaped.status).toBe("escaped");
    expect(escaped.impact).toBeNull();
  });
});

describe("terrain-aware landings", () => {
  it("lands on a flat terrain surface instead of the ellipsoid", () => {
    const terrain = flatTerrain(1000);
    const result = simulatePhysicalShot(
      equator,
      opposite,
      { ...shot, elevationDeg: 45 },
      { terrain },
    );
    expect(result.status).toBe("landed");
    expect(result.start.heightMeters).toBe(1002);
    expect(result.impact?.surface).toBe("terrain");
    expect(result.impact?.surfaceElevationMeters).toBe(1000);
    expect(result.impact?.position.heightMeters).toBe(1000);
    expect(result.model.terrain).toEqual({ id: "flat-test", version: "1" });
  });

  it("interpolates mountains and canyons and prioritizes high-resolution patches", () => {
    const terrain = syntheticTerrain();
    expect(terrain.maxElevationMeters).toBe(5000);
    expect(terrain.elevationMetersAt(0, 0)).toBe(5000);
    expect(terrain.elevationMetersAt(0.5, 0)).toBe(2500);
    expect(terrain.elevationMetersAt(0, 0.5)).toBe(2500);
    expect(terrain.elevationMetersAt(0.5, 0.5)).toBe(1250);
    expect(terrain.contains(0, 0)).toBe(true);
    expect(terrain.contains(2, 0)).toBe(false);
    expect(() => terrain.elevationMetersAt(2, 0)).toThrow(RangeError);
    const base = flatTerrain(1000);
    const patch = createTerrainGrid({
      id: "patch",
      version: "2",
      northLatitudeDeg: 0.5,
      southLatitudeDeg: -0.5,
      westLongitudeDeg: -0.5,
      eastLongitudeDeg: 0.5,
      columns: 2,
      rows: 2,
      elevationsMeters: new Int16Array([3000, 3000, 3000, 3000]),
    });
    const composite = createCompositeTerrain([base, patch]);
    expect(composite.elevationMetersAt(0, 0)).toBe(3000);
    expect(composite.elevationMetersAt(1, 1)).toBe(1000);
    expect(composite.contains(2, 2)).toBe(false);
    expect(composite.maxElevationMeters).toBe(3000);
    expect(() => createCompositeTerrain([])).toThrow(RangeError);
    expect(() => createCompositeTerrain([base]).elevationMetersAt(2, 2)).toThrow(RangeError);
    expect(groundElevationMeters(undefined, 0, 0)).toBe(0);
  });

  it("clamps ocean and below-sea-level cells to sea level for landing", () => {
    const ocean = createTerrainGrid({
      id: "ocean",
      version: "1",
      northLatitudeDeg: 1,
      southLatitudeDeg: -1,
      westLongitudeDeg: -1,
      eastLongitudeDeg: 1,
      columns: 2,
      rows: 2,
      elevationsMeters: new Int16Array([-1000, -1000, -1000, -1000]),
    });
    expect(ocean.maxElevationMeters).toBe(0);
    expect(groundElevationMeters(ocean, 0, 0)).toBe(0);
  });

  it("rejects malformed terrain grids", () => {
    const valid = {
      id: "bad",
      version: "1",
      northLatitudeDeg: 1,
      southLatitudeDeg: -1,
      westLongitudeDeg: -1,
      eastLongitudeDeg: 1,
      columns: 3,
      rows: 3,
      elevationsMeters: new Int16Array(9),
    };
    expect(() => createTerrainGrid({ ...valid, columns: 2 })).toThrow(RangeError);
    expect(() => createTerrainGrid({ ...valid, northLatitudeDeg: -2 })).toThrow(RangeError);
    expect(() => createTerrainGrid({ ...valid, eastLongitudeDeg: -2 })).toThrow(RangeError);
    expect(() => createTerrainGrid({ ...valid, rows: 1 })).toThrow(RangeError);
  });
});

describe("atmosphere, drag and wind", () => {
  it("uses an elevation-dependent standard atmosphere", () => {
    expect(standardAtmosphere.densityKgPerM3(0)).toBeCloseTo(1.225, 2);
    expect(standardAtmosphere.densityKgPerM3(-100)).toBeCloseTo(1.225, 2);
    expect(standardAtmosphere.densityKgPerM3(5000)).toBeLessThan(0.8);
    expect(standardAtmosphere.densityKgPerM3(10000)).toBeLessThan(0.5);
    expect(standardAtmosphere.densityKgPerM3(20000)).toBeLessThan(0.1);
    expect(standardAtmosphere.densityKgPerM3(100000)).toBeLessThan(1e-4);
    expect(vacuumAtmosphere.densityKgPerM3(0)).toBe(0);
    expect(() => standardAtmosphere.densityKgPerM3(Number.NaN)).toThrow(RangeError);
    expect(stillAir.windEcefMps([0, 0, 0], 0)).toEqual([0, 0, 0]);
    expect(() => constantWindEcef([Number.NaN, 0, 0])).toThrow(RangeError);
  });

  it("shortens a shot with air drag compared with vacuum", () => {
    const launch: PhysicalLaunch = {
      ...shot,
      elevationDeg: 30,
      maxSpeedMetersPerSecond: 2000,
      aerodynamics: { ballisticCoefficientKgPerM2: 5000 },
    };
    const drag = simulatePhysicalShot(equator, opposite, launch, {
      atmosphere: standardAtmosphere,
    });
    const vacuum = simulatePhysicalShot(equator, opposite, launch, {
      atmosphere: vacuumAtmosphere,
    });
    expect(drag.status).toBe("landed");
    expect(vacuum.status).toBe("landed");
    expect(drag.impact).not.toBeNull();
    expect(vacuum.impact).not.toBeNull();
    if (drag.impact && vacuum.impact) {
      const dragRange = surfaceDistanceMeters(equator, drag.impact.position);
      const vacuumRange = surfaceDistanceMeters(equator, vacuum.impact.position);
      expect(dragRange).toBeLessThan(vacuumRange);
    }
    expect(drag.model.drag).toBe(true);
    expect(drag.model.atmosphere?.id).toBe("us-standard-atmosphere-1976");
  });

  it("changes the landing with a frozen wind field", () => {
    const launch: PhysicalLaunch = {
      ...shot,
      elevationDeg: 20,
      maxSpeedMetersPerSecond: 500,
      aerodynamics: { ballisticCoefficientKgPerM2: 5000 },
    };
    const still = simulatePhysicalShot(equator, opposite, launch, {
      atmosphere: standardAtmosphere,
    });
    const tail = simulatePhysicalShot(equator, opposite, launch, {
      atmosphere: standardAtmosphere,
      wind: constantWindEcef([0, 50, 0], "test-wind", "7"),
    });
    const head = simulatePhysicalShot(equator, opposite, launch, {
      atmosphere: standardAtmosphere,
      wind: constantWindEcef([0, -50, 0], "test-wind", "7"),
    });
    expect(still.impact).not.toBeNull();
    expect(tail.impact).not.toBeNull();
    expect(head.impact).not.toBeNull();
    if (still.impact && tail.impact && head.impact) {
      const stillRange = surfaceDistanceMeters(equator, still.impact.position);
      const tailRange = surfaceDistanceMeters(equator, tail.impact.position);
      const headRange = surfaceDistanceMeters(equator, head.impact.position);
      expect(tailRange).toBeGreaterThan(headRange);
      expect(tail.model.wind).toEqual({ id: "test-wind", version: "7" });
      expect(stillRange).toBeGreaterThan(0);
    }
  });
});

describe("sensor tolerance", () => {
  it("returns raw and adjusted time-resolved trajectories", () => {
    const target = { latitudeDeg: 0, longitudeDeg: 0.01, heightMeters: 0 };
    const result = simulateWithTolerance(
      equator,
      target,
      { ...shot, elevationDeg: 45, power: 0.8 },
      1,
    );
    expect(result.algorithm).toBe("grid-v1");
    expect(result.adjusted.score).toBeGreaterThanOrEqual(result.raw.score);
    expect(result.adjusted.trajectory.length).toBeGreaterThan(1);
    expect(result.adjustedLaunch.azimuthDeg).toBeCloseTo(
      shot.azimuthDeg + result.correction.azimuthDeg,
      8,
    );
    expect(() => simulateWithTolerance(equator, target, shot, 6)).toThrow(RangeError);
  });
});
