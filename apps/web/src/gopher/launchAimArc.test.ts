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
    const canvas: Pick<HTMLCanvasElement, "dataset"> = { dataset: {} };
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

  it("wiggles real pasta only during the gesture and instantly restores the same shot guide", () => {
    const stage = new Group();
    const canvas: Pick<HTMLCanvasElement, "dataset"> = { dataset: {} };
    const draw = createLaunchAimArc(stage, canvas);
    const rider = new Vector3(1, 2, 3);
    const direction = aimDirection(5, 38, false);
    draw(direction, rider, false, 20, false);
    const beam = stage.getObjectByName("Shot aiming guide");
    if (!beam) throw new Error("Missing aiming guide");
    expect(beam.children).toHaveLength(2);
    const plain = beam.children[1];
    const worldTip = beam.localToWorld(new Vector3(0, 0, -1));
    draw(direction, rider, false, 20, false, 0.3);
    const noodles = beam.getObjectByName("Beam Noodles");
    if (!noodles) throw new Error("Missing noodle geometry");
    expect(noodles.children).toHaveLength(4);
    expect(plain?.visible).toBe(false);
    expect(noodles.visible).toBe(true);
    expect(canvas.dataset.aimGuideMaterial).toBe("noodles");
    expect(beam.localToWorld(new Vector3(0, 0, -1))).toEqual(worldTip);
    const strand = noodles.children[0] as Mesh<TubeGeometry, MeshBasicMaterial>;
    const pos = strand.geometry.getAttribute("position");
    const original = Array.from(pos.array);
    draw(direction, rider, false, 20, false, 0.5);
    expect(strand.geometry.getAttribute("position")).toBe(pos);
    expect(Array.from(pos.array)).not.toEqual(original);
    draw(direction, rider, true, 20, false);
    expect(plain?.visible).toBe(true);
    expect(noodles.visible).toBe(false);
    expect(canvas.dataset.aimGuideMaterial).toBeUndefined();
    expect(beam.localToWorld(new Vector3(0, 0, -1))).toEqual(worldTip);
  });

  it("pins the dig origin and ground entry while the loaded model moves", () => {
    const stage = new Group();
    const draw = createLaunchAimArc(stage, { dataset: {} });
    const guide = aimDirection(0, -60, true);
    draw(guide, new Vector3(1, 0.5, 1), true);
    const beam = stage.getObjectByName("Shot aiming guide");
    const entry = stage.getObjectByName("Dig ground entry");
    const launchPoint = beam?.position.clone();
    const entryPoint = entry?.position.clone();
    const moved = new Vector3(9, 1, 3);
    draw(guide, moved, true);
    expect(beam?.position).toEqual(launchPoint);
    expect(entry?.position).toEqual(entryPoint);
    draw(guide, moved, false);
    expect(beam?.position.x).toBe(9);
    expect(entry?.position.x).toBe(9);
  });

  it("keeps a live-camera dig on the sling centerline despite rider sway", () => {
    const stage = new Group();
    const draw = createLaunchAimArc(stage, { dataset: {} });
    const guide = aimDirection(0, -45, true);
    draw(guide, new Vector3(0.35, 0.5, 1), false, 0, true);
    const beam = stage.getObjectByName("Shot aiming guide");
    const entry = stage.getObjectByName("Dig ground entry");
    expect(beam?.position.x).toBe(0);
    expect(entry?.position.x).toBe(0);
    draw(guide, new Vector3(-0.35, 0.5, 1), true, 0, true);
    expect(beam?.position.x).toBe(0);
    expect(entry?.position.x).toBe(0);
  });

  it("rotates the second dig around the same origin without overwriting the actual beam", () => {
    const stage = new Group();
    const canvas: Pick<HTMLCanvasElement, "dataset"> = { dataset: {} };
    const drawActual = createLaunchAimArc(stage, canvas);
    const drawIdeal = createLaunchAimArc(stage, canvas, true);
    const rider = new Vector3(2, 0.5, 3);
    drawActual(aimDirection(0, -45, false), rider, true);
    drawIdeal(aimDirection(0, -30, false), rider, true, 90);
    const ideal = stage.getObjectByName("Ideal dig aiming guide");
    const tip = ideal?.localToWorld(new Vector3(0, 0, -1));
    const idealEntry = stage.children.at(-1);
    expect(tip?.x).toBeGreaterThan(rider.x);
    expect(tip?.z).toBeCloseTo(rider.z - 0.18);
    expect(idealEntry?.position.x).toBeGreaterThan(rider.x);
    expect(idealEntry?.position.z).toBeCloseTo(rider.z - 0.18);
    expect(canvas.dataset.aimArc).toBe("-45");
    expect(canvas.dataset.idealAimArc).toBe("-30");
    expect(canvas.dataset.digEntry).toBe("visible");
    expect(canvas.dataset.idealDigEntry).toBe("visible");
  });
});
