/** Pool the impact debris so a gag needs only two extra particle draw calls. */
import type { Vector3 } from "three";
import {
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  MeshBasicMaterial,
  Object3D,
} from "three";
import type { FightKind } from "./fightTiming";

const colors = {
  pillow: ["#fdf6ea", "#dcf1ff", "#faffff"],
  food: ["#f5a352", "#fece75", "#ce5374"],
  snowball: ["#ecfdff", "#b8edff", "#fbffff"],
} as const;
const count = 19;
const phi = 2.399963;

export function makeFightBurst(kind: FightKind) {
  const root = new Group();
  const particles = new InstancedMesh(
    new IcosahedronGeometry(1, kind === "pillow" ? 1 : 0),
    new MeshBasicMaterial(),
    count,
  );
  const puffs = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    new MeshBasicMaterial({
      color: colors[kind][1],
      depthWrite: false,
      transparent: true,
    }),
    6,
  );
  particles.frustumCulled = puffs.frustumCulled = false;
  const tmp = new Object3D();
  const color = new Color();
  for (let i = 0; i < count; i++) particles.setColorAt(i, color.set(colors[kind][i % 3] ?? "#fff"));
  root.add(puffs, particles);
  root.visible = false;
  return {
    root,
    show(time: number, at: Vector3, facing: Vector3): void {
      root.visible = time >= 0 && time < 1;
      if (!root.visible) return;
      root.position.copy(at);
      const growth = 1 - (1 - time) ** 1.7;
      const fade = 1 - MathUtils.smoothstep(time, 0.19, 1);
      puffs.material.opacity = 0.27 * (1 - MathUtils.smoothstep(time, 0, 0.65));
      for (let i = 0; i < count; i++) {
        const angle = phi * i;
        const distance = (0.17 + 0.076 * (i % 7)) * growth;
        tmp.position.set(
          Math.cos(angle) * distance + facing.x * distance * 0.32,
          Math.sin(angle) * distance * 0.79 + 0.2 * growth - 0.36 * time ** 2,
          Math.sin(angle) * distance * 0.27 + 0.11 * growth + facing.z * distance * 0.32,
        );
        const size = (0.018 + 0.008 * (i % 4)) * fade;
        tmp.scale.set(size, size, size);
        if (kind === "pillow") tmp.scale.set(size * 0.79, size * 2.1, size * 0.38);
        tmp.rotation.set(0.71 * i + time * 5, 0.88 * i - time * 5, 0.21 * i + time * 8);
        tmp.updateMatrix();
        particles.setMatrixAt(i, tmp.matrix);
        if (i < puffs.count) {
          tmp.position.multiplyScalar(0.54);
          tmp.scale.setScalar((0.067 + 0.08 * growth) * fade);
          tmp.updateMatrix();
          puffs.setMatrixAt(i, tmp.matrix);
        }
      }
      particles.instanceMatrix.needsUpdate = puffs.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      for (const mesh of [particles, puffs]) {
        mesh.dispose();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      root.removeFromParent();
    },
  };
}
