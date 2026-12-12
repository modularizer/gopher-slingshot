/** Portrait blending cannot move the camera through the two characters. */
import { describe, expect, it } from "vitest";
import { Group, PerspectiveCamera } from "three";
import type { GopherModel } from "./gopherModel";
import { teddyCamera, teddyPeek } from "./teddyGift";

describe("teddy flight photography", () => {
  it("keeps a full-body radius when turning from an opposite view", () => {
    const gopher = { root: new Group() } as GopherModel;
    const camera = new PerspectiveCamera();
    camera.position.set(-1.65, 0.4, -2.18);
    camera.lookAt(0, 0.45, 0);
    teddyCamera()(camera, gopher, 0.5);
    expect(Math.hypot(camera.position.x, camera.position.z)).toBeGreaterThan(2.18);
  });

  it("shows the plush in two beats and preserves the normal landing camera", () => {
    expect(teddyPeek(0)).toBeGreaterThan(0.7);
    expect(teddyPeek(3)).toBe(0);
    expect(teddyPeek(8.45)).toBeGreaterThan(0.5);
    expect(teddyPeek(11)).toBe(0);
  });
});
