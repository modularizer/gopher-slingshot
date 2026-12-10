/** The tunnel gag is deterministic, lightweight and independent of the replay route. */
import { describe, expect, it, vi } from "vitest";
import { Group, Mesh, Vector3 } from "three";
import { createTunnelWrongTurn } from "./tunnelWrongTurn";

describe("wrong-turn gag", () => {
  it("flips a stationary sign in Jerry’s wake without changing the path vectors", () => {
    const parent = new Group();
    const gag = createTunnelWrongTurn(parent);
    const anchor = new Vector3(0, -3, -12);
    const direction = new Vector3(0, 0, -4);
    const sign = parent.children[0];
    const swivel = parent.getObjectByName("Tunnel sign swivel");
    expect(sign?.visible).toBe(false);
    gag.update(-0.65, anchor, direction);
    expect(sign?.visible).toBe(true);
    expect(sign?.position.x).toBeLessThan(anchor.x);
    expect(swivel?.rotation.y).toBeCloseTo(Math.PI * 0.5);
    gag.update(1.1, anchor, direction);
    expect(swivel?.rotation.y).toBeCloseTo(Math.PI * 1.5, 1);
    expect(anchor.toArray()).toEqual([0, -3, -12]);
    expect(direction.toArray()).toEqual([0, 0, -4]);
    gag.update(2, anchor, direction);
    expect(sign?.visible).toBe(false);
  });

  it("releases scene resources once and removes only its own group", () => {
    const parent = new Group();
    const unrelated = new Group();
    parent.add(unrelated);
    const gag = createTunnelWrongTurn(parent);
    const plate = parent.getObjectByName("Tunnel sign swivel")?.children[1];
    if (!(plate instanceof Mesh)) throw new Error("Missing plate");
    const geometry = vi.spyOn(plate.geometry, "dispose");
    gag.dispose();
    gag.dispose();
    expect(parent.children).toEqual([unrelated]);
    expect(geometry).toHaveBeenCalledOnce();
  });
});
