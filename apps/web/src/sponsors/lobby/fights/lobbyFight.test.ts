/** Play fights use existing cast transforms and clean up all scene-owned assets. */
import { Group, Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createPlayFight, fightPose, type FightKind } from "./lobbyFight";

const kinds = ["pillow", "food", "snowball"] satisfies FightKind[];

function rig(x: number) {
  const group = new Group();
  group.position.x = x;
  const head = new Object3D();
  head.name = "Head";
  head.position.y = 0.7;
  const hand = new Object3D();
  hand.name = "Hand.R";
  hand.position.set(0.1, 0.45, 0.15);
  group.add(head, hand);
  return group;
}

describe("lobby fight stage layer", () => {
  it.each(kinds)("arcs the %s from a paw to a soft burst, with no retained assets", (kind) => {
    const stage = new Group();
    stage.rotation.y = 0.45;
    stage.position.set(1.9, 0.24, 3);
    const a = rig(-0.6);
    const b = rig(0.6);
    stage.add(a, b);
    const flight = createPlayFight(stage);
    flight.update(kind, 0.3, a, b);
    const layer = stage.getObjectByName("Wardrobe play fight");
    const prop = layer?.children[0];
    const burst = layer?.children[1];
    expect(prop?.visible).toBe(true);
    expect(prop?.position.x).toBeCloseTo(-0.3);
    expect(burst?.visible).toBe(false);
    flight.update(kind, 0.393, a, b);
    expect(prop?.position.y).toBeGreaterThan(0.86);
    flight.update(kind, 0.5, a, b);
    expect(prop?.visible).toBe(false);
    expect(burst?.visible).toBe(true);
    expect(burst?.position.x).toBeCloseTo(0.41);
    flight.dispose();
    expect(stage.children).toEqual([a, b]);
    expect(a.position.distanceTo(new Vector3(-0.6, 0, 0))).toBe(0);
    expect(b.position.distanceTo(new Vector3(0.6, 0, 0))).toBe(0);
  });

  it("returns both actors to idle and crouches noticeably for the snow dodge", () => {
    const snow = fightPose("snowball", 0.49, "receiver");
    const pillow = fightPose("pillow", 0.49, "receiver");
    expect(snow.lift).toBeLessThan(pillow.lift - 0.09);
    for (const kind of kinds)
      for (const actor of ["thrower", "receiver"] as const)
        expect(fightPose(kind, 1, actor)).toEqual({ turn: 0, lean: 0, lift: 0, flinch: 0 });
  });
});
