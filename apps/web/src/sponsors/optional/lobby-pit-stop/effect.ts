/** Engineer's backstage detour, using the original approved action and shared molded booth. */
import { Group, MathUtils, Vector3 } from "three";
import type { GopherModel } from "../../../gopher/gopherModel";
import { makePortableRestroom } from "./portableRestroom";

const smooth = MathUtils.smoothstep;
export const pitStopSeconds = 7.2;

export function lobbyPitStopAct(actor: GopherModel) {
  const booth = makePortableRestroom();
  const { root: shell, door } = booth;
  const root = actor.root;
  const neutral = root.position.clone();
  const facing = root.quaternion.clone();
  const visible = root.visible;
  const get = (name: string) =>
    root.getObjectByName(name) ?? root.getObjectByName(name.replace(".", ""));
  const legs = [get("Leg.L"), get("Leg.R")];
  const arms = [get("UpperArm.L"), get("UpperArm.R")];
  const head = get("Head");
  const stage = new Group();
  const step = new Vector3();
  root.parent?.add(stage);
  stage.add(shell);
  function gait(foot: number, relief: number): void {
    legs[0]?.rotateX(0.42 * foot);
    legs[1]?.rotateX(-0.42 * foot);
    head?.rotateX(-0.17 * relief);
    arms[0]?.rotateX(-0.27 * foot - 0.18 * relief);
    arms[1]?.rotateX(0.27 * foot);
  }
  return {
    draw(t: number): void {
      const left = smooth(t, 0.65, 2.21);
      const returned = smooth(t, 4.67, 6.38);
      const crossing = left * (1 - returned);
      const motion = Math.sin(Math.PI * left) + Math.sin(Math.PI * returned);
      const occupied = t > 2.07 && t < 4.78;
      const flutter = Math.sin(t * 38) * smooth(t, 3.11, 3.21) * (1 - smooth(t, 3.52, 3.81));
      const appear = smooth(t, 0.02, 0.44) * (1 - smooth(t, 6.49, 7.16));
      shell.visible = appear > 0.01;
      shell.scale.setScalar(0.64 * appear);
      shell.position.set(neutral.x + 0.85, neutral.y - 0.15, neutral.z - 0.76);
      shell.rotation.set(flutter * 0.034, -0.22, flutter * 0.036);
      const goIn = smooth(t, 1.05, 1.63) * (1 - smooth(t, 2.11, 2.45));
      const goOut = smooth(t, 4.22, 4.62) * (1 - smooth(t, 5.02, 5.46));
      door.rotation.y = -1.38 * Math.max(goIn, goOut);
      booth.setOccupied(occupied);
      root.visible = visible && (t < 2.08 || t > 4.67);
      if (!root.visible) return;
      actor.pose("Idle", (0.14 + t * 0.2) % 1);
      const foot = Math.sin(t * 21) * motion;
      const relief = Math.sin(Math.PI * smooth(t, 6.36, 6.85));
      root.position
        .copy(neutral)
        .add(
          step.set(
            0.84 * smooth(crossing, 0, 0.78),
            -0.085 * crossing + Math.abs(foot) * 0.055 + relief * 0.055,
            -0.18 * crossing - 0.44 * smooth(crossing, 0.56, 1),
          ),
        );
      root.quaternion.copy(facing);
      const enter = smooth(t, 0.47, 0.83) * (1 - smooth(t, 2.03, 2.38));
      const retreat = smooth(t, 4.66, 4.93) * (1 - smooth(t, 5.99, 6.45));
      root.rotateY(2.16 * enter - 0.9 * retreat);
      root.rotateZ(0.06 * foot);
      gait(foot, relief);
      actor.expressSulk(0);
    },
    dispose(): void {
      root.position.copy(neutral);
      root.quaternion.copy(facing);
      root.visible = visible;
      actor.pose("Idle", 0.15);
      stage.removeFromParent();
      booth.dispose();
    },
  };
}
