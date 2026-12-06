/** The orbit may cross a roof rail without hiding it from the orthogonal inset. */
import { BoxGeometry, Group, Mesh, Scene, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createAimSightline, roofRailsName } from "./aimSightline";

describe("aim sightline", () => {
  it("only hides the rail between the eye and the rider, and restores it for the inset", () => {
    const scene = new Scene();
    const roof = new Group();
    const rails = new Group();
    rails.name = roofRailsName;
    const front = new Mesh(new BoxGeometry(4, 0.6, 0.2));
    const back = new Mesh(new BoxGeometry(4, 0.6, 0.2));
    front.position.z = 2;
    back.position.z = -2;
    rails.add(front, back);
    roof.add(rails);
    scene.add(roof);

    const draw = createAimSightline();
    const rider = new Vector3(0, 0, 0);
    draw(scene, new Vector3(0, 0, 3), rider, () => {
      expect(front.visible).toBe(false);
      expect(back.visible).toBe(true);
    });
    expect(front.visible).toBe(true);
    draw(scene, new Vector3(0, 3, 3), rider, () => {
      expect(front.visible).toBe(true);
    });
  });
});
