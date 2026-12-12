/** The clockwork mascot moves inward on phones but remains tappable. */
import { describe, expect, it } from "vitest";
import { Group, Ray, Vector3 } from "three";
import { operatorHitTest } from "./turntableOperatorHit";

describe("spin mascot hit area", () => {
  it("follows the monkey from the wide layout to the compact layout", () => {
    const puppet = new Group();
    const hit = operatorHitTest(puppet);
    const pointer = (x: number, z: number) =>
      new Ray(new Vector3(x, 0.86, z + 3), new Vector3(0, 0, -1));
    puppet.position.set(4.53, 0, 0.57);
    expect(hit(pointer(4.72, 0.57))).toBe(true);
    puppet.position.set(3.22, 0, 1.14);
    expect(hit(pointer(3.41, 1.14))).toBe(true);
    expect(hit(pointer(4.72, 1.14))).toBe(false);
  });
});
