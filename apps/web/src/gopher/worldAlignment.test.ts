/** An aiming orbit must rotate the actual launcher and local trajectory frame together. */
import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { StageInput } from "./gopherStage";
import { manualLookDirection } from "./manualAimCamera";
import { createWorldAlignment } from "./worldAlignment";
import { frameLockedDigCamera } from "./launchDualView";
import { rearView } from "./useLaunchView";

const opts: StageInput = {
  launcher: "sapling",
  costume: "classic",
  power: 0.5,
  elevation: 29,
  holding: false,
  presentation: undefined,
  reducedMotion: false,
};

describe("live launch world alignment", () => {
  it.each([38, 129, 319])("keeps the %s° heading applied to the launcher and beam", (heading) => {
    const props = new Group();
    const direction = new Vector3(0, 0, -1);
    const scene = new Scene().add(props);
    const camera = new PerspectiveCamera();
    const alignment = createWorldAlignment(props, camera, new Vector3());
    props.rotation.y = (-heading * Math.PI) / 180; // already applied by manual framing
    expect(alignment.arrange(scene, opts, true)).toBe(true);
    props.updateWorldMatrix(true, false);
    const actual = direction.transformDirection(props.matrixWorld);
    expect(actual.distanceTo(manualLookDirection(new Vector3(), heading, 0))).toBeLessThan(1e-12);
    expect(alignment.turn()).toBeCloseTo((-heading * Math.PI) / 180);
  });

  it("still aligns phone-driven furniture with the sensor heading", () => {
    const props = new Group();
    const scene = new Scene().add(props);
    const alignment = createWorldAlignment(props, new PerspectiveCamera(), new Vector3());
    expect(alignment.arrange(scene, { ...opts, worldHeading: 64 }, false)).toBe(true);
    expect(props.rotation.y).toBeCloseTo((-64 * Math.PI) / 180);
    expect(alignment.arrange(scene, opts, false)).toBe(false);
    expect(props.rotation.y).toBe(0);
  });

  it("orbits the phone camera while keeping the loaded launcher and beam in world space", () => {
    const props = new Group();
    const camera = new PerspectiveCamera();
    const focus = new Vector3();
    const scene = new Scene().add(props);
    const alignment = createWorldAlignment(props, camera, focus);
    const draw = (heading: number) => {
      camera.position.set(0, 2, 5);
      focus.set(0, 1, 0);
      camera.lookAt(focus);
      expect(
        alignment.arrange(scene, { ...opts, worldHeading: 45, cameraHeading: heading }, false),
      ).toBe(true);
      expect(props.rotation.y).toBeCloseTo(-Math.PI / 4);
      expect(alignment.turn()).toBeCloseTo((-heading * Math.PI) / 180);
      return camera.position.clone();
    };
    expect(draw(45).distanceTo(draw(135))).toBeCloseTo(5 * Math.SQRT2);
  });
});

describe("locked Dig camera projection", () => {
  it("looks through the rear lens without moving its world-space eye or the shot", () => {
    const camera = new PerspectiveCamera(48, 0.5);
    const direction = new Vector3();
    const scratch = new Vector3();
    const start = rearView({ alpha: 0, beta: 60, gamma: 0 } as DeviceOrientationEvent, 0);
    const turn = rearView({ alpha: 270, beta: 120, gamma: 0 } as DeviceOrientationEvent, 0);
    expect(start).toBeDefined();
    expect(turn).toBeDefined();
    if (!start || !turn) return;
    frameLockedDigCamera(camera, start, 0, 0, scratch);
    const eye = camera.position.clone();
    camera.getWorldDirection(direction);
    expect(direction.y).toBeCloseTo(-0.5);
    expect(direction.z).toBeLessThan(0);
    frameLockedDigCamera(camera, turn, (-3 * Math.PI) / 2, 0, scratch);
    camera.getWorldDirection(direction);
    expect(direction.y).toBeCloseTo(0.5);
    expect(direction.x).toBeGreaterThan(0);
    expect(camera.position.distanceTo(eye)).toBe(0);
  });
});
