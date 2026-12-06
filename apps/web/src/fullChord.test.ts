/** Phone directions and unlimited digging reach the same real endpoint at every pull. */
import { simulatePhysicalShot, surfaceDistanceMeters } from "@gopher/engine";
import { describe, expect, it } from "vitest";
import { projectCameraAxis, projectOrientation, readOrientation } from "./controls";
import { launchElevationFromTilt } from "./rangeIntent";

const origin = { latitudeDeg: 0, longitudeDeg: 0, heightMeters: 0 };
const target = { latitudeDeg: 0, longitudeDeg: 180, heightMeters: 0 };
const testShot = {
  azimuthDeg: 90,
  elevationDeg: -90,
  maxSpeedMetersPerSecond: 60,
  maxTunnelMeters: 365.76,
  power: 0.1,
};

describe("straight-through digging", () => {
  it("exits on the other side from a vertically downward phone at any power", () => {
    const outcomes = [0, 0.1, 1].map((power) =>
      simulatePhysicalShot(origin, target, {
        ...testShot,
        completeTunnel: true,
        power,
      }),
    );
    expect(outcomes[0]?.status).toBe("landed");
    expect(outcomes[0]?.landing).toEqual(outcomes[2]?.landing);
    expect(outcomes[1]?.trajectory).toEqual(outcomes[2]?.trajectory);
    const landing = outcomes[0]?.landing;
    if (!landing) throw new Error("Expected an exit");
    expect(surfaceDistanceMeters(landing, target)).toBeLessThan(1);
    expect(simulatePhysicalShot(origin, target, testShot).status).toBe("underground");
  });

  it("does not fabricate an exit for a shallow line above the Earth", () => {
    const shot = simulatePhysicalShot({ ...origin, heightMeters: 10_000 }, target, {
      ...testShot,
      elevationDeg: -1,
      completeTunnel: true,
    });
    expect(shot.status).toBe("no-shot");
    expect(shot.landing).toBeNull();
  });

  it("keeps the same shot heading with a level camera grip or a flatter top-edge grip", () => {
    const photoGrip = { alpha: 60, beta: 74, gamma: 0 };
    const edgeGrip = { ...photoGrip, beta: 16 };
    const photo = projectOrientation(photoGrip, 0);
    const edge = projectOrientation(edgeGrip, 0);
    const camera = projectCameraAxis(photoGrip);
    if (!photo || !edge || !camera) throw new Error("Expected valid phone orientations");
    expect(photo.heading).toBeCloseTo(edge.heading);
    expect(photo.heading).toBeCloseTo(camera.heading);
    expect(photo.elevation).toBeGreaterThan(edge.elevation);
  });

  it("motion aim follows the physical phone tip, not the rotated page edge", () => {
    const attitude = { alpha: 270, beta: -90, gamma: 0 };
    const viewport = projectOrientation(attitude, 90);
    const physical = readOrientation(attitude as DeviceOrientationEvent);
    expect(physical?.elevation).toBeCloseTo(-90);
    expect(viewport?.elevation).toBeCloseTo(0);
    expect(launchElevationFromTilt(-30, 2)).toBe(-30);
    expect(launchElevationFromTilt(-30, 19)).toBe(19);
  });
});
