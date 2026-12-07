/** Manual aim must frame the rider above the pedestal before a player touches the stage. */
import { Group, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createManualAimCamera } from "./manualAimCamera";

describe("manual aiming camera", () => {
  it.each([-89, -30, 12, 55, 89])("frames the rider at an aim elevation of %s°", (elevation) => {
    const camera = new PerspectiveCamera(32, 390 / 800, 0.08, 90);
    const rig = new Group();
    const element = { dataset: {} } as HTMLCanvasElement;
    const frame = createManualAimCamera(camera, rig, element);
    const rest = new Vector3(0, 0.52, 0);
    const focus = frame({ heading: 27, elevation, zoom: 1 }, rest);
    if (!focus) throw new Error("Expected the manual viewing target");
    expect(camera.position.y).toBeGreaterThanOrEqual(1.4);
    expect(Math.hypot(camera.position.x - focus.x, camera.position.z - focus.z)).toBeGreaterThan(4);
    expect(Number(element.dataset.pullX)).toBeCloseTo(0.5, 2);
    expect(Number(element.dataset.pullY)).toBeGreaterThan(0.25);
    expect(Number(element.dataset.pullY)).toBeLessThan(0.75);
  });
});
