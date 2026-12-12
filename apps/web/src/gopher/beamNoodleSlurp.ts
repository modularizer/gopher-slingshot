/** Pull the visible noodles into the real launch gopher's mouth without changing its path. */
import { Vector3, type Object3D } from "three";
import type { GopherModel } from "./gopherModel";
import { createNoodleBundle } from "./beamNoodles";

const clamp = (x: number): number => Math.max(0, Math.min(1, x));
const fullMotionSeconds = 0.86;

export function createNoodleSlurp() {
  const prop = createNoodleBundle([0.023, 0.019, 0.021]);
  prop.root.name = "Noodles being slurped";
  const mouthOffset = new Vector3(0, -0.098, 0.232);
  const scale = new Vector3();
  let head: Object3D | undefined;
  let jaw: Object3D | undefined;

  return {
    update(gopher: GopherModel, seconds: number | undefined): void {
      prop.root.visible = seconds !== undefined && seconds < fullMotionSeconds;
      if (seconds === undefined || !prop.root.visible) return;
      const nextHead = gopher.root.getObjectByName("Head");
      if (head !== nextHead) {
        head = nextHead;
        if (!head) return;
        jaw = gopher.root.getObjectByName("Jaw");
        const meters = Math.max(0.01, head.getWorldScale(scale).y);
        head.add(prop.root);
        prop.root.scale.setScalar(1 / meters);
        prop.root.position.copy(mouthOffset).multiplyScalar(1 / meters);
      }
      const at = clamp(seconds / fullMotionSeconds);
      const chew = (1 - at) * (0.09 + 0.23 * Math.sin(at * 3.5 * Math.PI) ** 2);
      jaw?.rotateX(chew);
      // First hang below the muzzle, then coil into it. Endpoints are hidden inside the lip.
      const length = (1 - clamp((at - 0.16) / 0.84)) ** 1.3;
      prop.update((u, lane) => {
        const wobble = (1 - u * 0.25) * Math.sin(u * 9 - seconds * 15 + lane);
        return [
          u * length * (0.103 * (lane - 1) + 0.12 * wobble),
          (-0.34 * u ** 1.18 + 0.06 * u * wobble) * length,
          (0.42 * u + 0.12 * Math.sin(Math.PI * u)) * length,
        ];
      });
    },
    dispose(): void {
      prop.dispose();
    },
  };
}
