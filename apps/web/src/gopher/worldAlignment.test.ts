/** An aiming orbit must rotate the actual launcher and local trajectory frame together. */
import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { StageInput } from "./gopherStage";
import { manualLookDirection } from "./manualAimCamera";
import { createWorldAlignment } from "./worldAlignment";
import { centerUncommittedDig } from "./stageInput";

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

describe("live dig centerline", () => {
  it("stabilizes only the pre-lock camera-backed dig", () => {
    const dig = { ...opts, cameraFeed: true, elevation: -35 };
    expect(centerUncommittedDig(dig)).toBe(true);
    expect(centerUncommittedDig({ ...dig, cameraHeading: 0 })).toBe(false);
    expect(centerUncommittedDig({ ...dig, elevation: 35 })).toBe(false);
    expect(centerUncommittedDig({ ...dig, cameraFeed: false })).toBe(false);
  });
});
