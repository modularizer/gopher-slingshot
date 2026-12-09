/** Live aim is calculated directly and can update without rebuilding GPU geometry. */
import { describe, expect, it } from "vitest";
import { Group, type Mesh, type MeshBasicMaterial, type TubeGeometry, Vector3 } from "three";
import { aimDirection, approximateAimEndpoint, previewMeters } from "../aimTrajectory";
import { mapBearingDegrees } from "../bearing";
import { launchers } from "../locations";
import { requestedRange } from "../rangeIntent";
import { createLaunchAimArc } from "./launchAimArc";

describe("instant aim preview", () => {
  it("updates range linearly with pull, shows only the opening metres, and hides when unloaded", () => {
    for (const { range } of launchers) {
      for (const pull of [0, 2.5, 25, 50, 75, 100]) {
        expect(requestedRange(range, pull)).toBeCloseTo((range * pull) / 100, 6);
      }
    }
    expect(aimDirection(0, 38, true)).toBeUndefined();
    expect(aimDirection(5, 60, false)?.lengthMeters).toBeCloseTo(10);
    expect(aimDirection(1_092 * 1609.344, 20, true)).toEqual({
      elevation: 38,
      lengthMeters: previewMeters,
    });
  });

  it("shows the actual tunnel slope before loading and never substitutes automatic loft", () => {
    for (const angle of [-4, -35, -75, -90]) {
      const guide = aimDirection(0, angle, true);
      expect(guide?.elevation).toBe(angle);
      expect(guide?.lengthMeters).toBeGreaterThan(0);
      expect(aimDirection(900_000, angle, false)).toEqual(guide);
    }
  });

  it("preserves the map-versus-heading distinction without solving the flight", () => {
    const from = { latitudeDeg: 45, longitudeDeg: 0, heightMeters: 0 };
    const near = approximateAimEndpoint(from, 90, 100);
    const far = approximateAimEndpoint(from, 90, 4_000_000);
    expect(mapBearingDegrees(from, near)).toBeCloseTo(90, 2);
    expect(mapBearingDegrees(from, far)).toBeCloseTo(106.1, 1);
  });

  it("reuses the beam meshes as the player changes pull and tilt", () => {
    const stage = new Group();
    const canvas = { dataset: {} } as HTMLCanvasElement;
    const draw = createLaunchAimArc(stage, canvas);
    const rider = new Vector3(1, 2, 3);
    expect(draw(aimDirection(5, 60, false), rider)).toBe(true);
    const beam = stage.children[0];
    expect(beam).toBeDefined();
    if (!beam) return;
    const pieces = [...beam.children];
    expect(beam.scale.z).toBeCloseTo(10);
    expect(draw(aimDirection(900_000, 38, true), rider)).toBe(true);
    expect(beam.children).toEqual(pieces);
    expect(beam.scale.z).toBe(previewMeters);
    expect(canvas.dataset.aimArc).toBe("38");
    const core = beam.children[1] as Mesh<TubeGeometry, MeshBasicMaterial>;
    expect(core.material.depthTest).toBe(true);
    const colors = core.geometry.getAttribute("color").array;
    const original = Array.from(colors);
    expect(draw(aimDirection(0, -64, true), rider)).toBe(true);
    expect(beam.children).toEqual(pieces);
    expect(beam.rotation.x).toBeCloseTo((-64 * Math.PI) / 180);
    expect(canvas.dataset.aimArc).toBe("-64");
    const tip = beam.localToWorld(new Vector3(0, 0, -1));
    expect(tip.y).toBeLessThan(0);
    expect(core.material.depthTest).toBe(false);
    expect(Array.from(colors)).not.toEqual(original);
    const entry = stage.getObjectByName("Dig ground entry");
    expect(entry?.visible).toBe(true);
    expect(canvas.dataset.digEntry).toBe("visible");
    expect(entry?.position.x).toBe(rider.x);
    expect(entry?.position.z).toBeCloseTo(rider.z - 0.18 - 2.67 / Math.tan((64 * Math.PI) / 180));
    expect(draw(aimDirection(0, -0.5, true), rider)).toBe(true);
    expect(entry?.visible).toBe(false);
    expect(canvas.dataset.digEntry).toBeUndefined();
    expect(draw(aimDirection(900_000, 38, true), rider)).toBe(true);
    expect(core.material.depthTest).toBe(true);
    expect(entry?.visible).toBe(false);
    expect(Array.from(colors)).toEqual(original);
    expect(draw(undefined, rider)).toBe(false);
    expect(beam.visible).toBe(false);
  });
});
