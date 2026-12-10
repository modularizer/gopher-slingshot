/** Keep the tunnel gag and Jerry in the same shot without changing the tunnel route. */
import { Group, Vector3, type PerspectiveCamera, type Scene } from "three";
import type { TunnelCameo } from "../sponsors/cameoSchedule";
import { optionalReplayGags } from "../sponsors/optionalReplayGags";
import { mountOptionalGag } from "../sponsors/mountOptionalGag";
import { tunnelFade, type TunnelRoute } from "./cinematicTunnelPath";

export function mountTunnelAct(scene: Scene, route: TunnelRoute, id?: TunnelCameo) {
  const create = id && optionalReplayGags[id].peek();
  if (!create) return;
  const root = new Group();
  const at = 3.2;
  const direction = new Vector3();
  const anchor = route.sample(at, new Vector3(), direction);
  const act = mountOptionalGag(() => create(root), root);
  if (!act) return;
  scene.add(root);
  const focus = new Vector3();
  const shift = new Vector3();
  return {
    update(seconds: number): void {
      act.update(seconds - at, anchor, direction);
    },
    frame(camera: PerspectiveCamera, rider: Vector3, seconds: number, fov: number): void {
      const t = seconds - at;
      const framing = tunnelFade(-1.15, -0.48, t) * (1 - tunnelFade(0.78, 1.34, t));
      if (framing <= 0) return;
      shift.copy(anchor).sub(rider);
      camera.position.addScaledVector(shift, 0.7 * framing);
      camera.position.x += 0.65 * framing;
      camera.position.y += 0.4 * framing;
      focus.copy(rider).addScaledVector(shift, 0.68 * framing);
      focus.y += 0.37;
      camera.lookAt(focus);
      camera.fov = fov + (camera.aspect < 0.85 ? 17 : 9) * framing;
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      act.dispose();
      root.removeFromParent();
    },
  };
}
