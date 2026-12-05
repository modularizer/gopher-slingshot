/** The rendered chase vector and desktop gesture use the same launch heading and pitch. */
import { Group, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { orbitAim } from "./manualOrbitGesture";
import { createLauncher } from "./gopher/launcherArt";
import { manualLookDirection, orthogonalSideDirection } from "./gopher/manualAimCamera";

describe("camera driven aim", () => {
  it("looks north at zero, east when aimed right, and above ground as pitch rises", () => {
    const direction = new Vector3();
    manualLookDirection(direction, 0, 0);
    expect(direction.z).toBeCloseTo(-1);
    const mouseAim = orbitAim(0, 0, 90 / 0.42, -30 / 0.38);
    manualLookDirection(direction, mouseAim.heading, mouseAim.elevation);
    expect(direction.x).toBeCloseTo(Math.sqrt(3) / 2);
    expect(direction.y).toBeCloseTo(0.5);
    expect(direction.z).toBeCloseTo(0);
  });

  it("keeps the inset level and exactly perpendicular at steep pitches and any heading", () => {
    const view = new Vector3();
    const side = new Vector3();
    for (const heading of [0, 45, 120, 359]) {
      for (const elevation of [-89, -23, 0, 48, 89]) {
        manualLookDirection(view, heading, elevation);
        orthogonalSideDirection(side, view);
        expect(side.length()).toBeCloseTo(1);
        expect(side.dot(view)).toBeCloseTo(0);
        expect(side.y).toBe(0);
      }
    }
  });

  it("keeps the rider seat in rig coordinates when the launcher turns in the scene", () => {
    const rig = new Group();
    const launcher = createLauncher("continent");
    rig.add(launcher.root);
    launcher.update(0.45, -1, 25);
    const initial = launcher.seat.clone();
    rig.rotation.y = -1.8;
    launcher.update(0.45, -1, 25);
    expect(launcher.seat.distanceTo(initial)).toBeLessThan(1e-6);
  });

  it("wraps a pan and tilts into Earth without changing pull", () => {
    const direction = orbitAim(350, 12, 50, 60);
    expect(direction.heading).toBeCloseTo(11);
    expect(direction.elevation).toBeLessThan(0);
    expect(orbitAim(0, 0, 0, 4000).elevation).toBe(-89);
  });
});
