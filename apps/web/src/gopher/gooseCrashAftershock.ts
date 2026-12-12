/** The recoiling emergency spring and sawdust only exist in the comedy replay. */
import {
  CatmullRomCurve3,
  DodecahedronGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TubeGeometry,
  Vector3,
} from "three";

export const springLaunchAt = 4.2;
export const springCatchAt = 6.15;
const burstShape = new DodecahedronGeometry(0.062, 0);

export function gooseCrashAftershock(parent: Group) {
  const root = new Group();
  parent.add(root);
  const points = Array.from({ length: 85 }, (_, i) => {
    const t = i / 84;
    const angle = t * Math.PI * 10;
    const radius = 0.24 + 0.026 * Math.sin(t * Math.PI);
    return new Vector3(radius * Math.cos(angle), (t - 0.5) * 0.44, radius * Math.sin(angle));
  });
  const spring = new Mesh(
    new TubeGeometry(new CatmullRomCurve3(points), 84, 0.028, 8, false),
    new MeshStandardMaterial({ color: 0xe0ae5b, metalness: 0.46, roughness: 0.36 }),
  );
  root.add(spring);
  const dust = Array.from({ length: 26 }, (_, i) => {
    const item = new Mesh(
      burstShape.clone(),
      new MeshStandardMaterial({
        color: i % 3 === 0 ? 0x72482c : 0xf5d5a7,
        roughness: 1,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    root.add(item);
    return item;
  });
  const origin = new Vector3(0.04, 0.93, 0.11);
  const socket = new Vector3();
  return {
    root,
    pose(t: number, head: Group): void {
      const f = Math.min(1, Math.max(0, (t - springLaunchAt) / (springCatchAt - springLaunchAt)));
      spring.visible = t >= springLaunchAt;
      head.updateWorldMatrix(true, false);
      head.localToWorld(socket.set(0, 1.4, 0.27));
      spring.position.copy(origin).lerp(socket, f);
      spring.position.y += Math.sin(Math.PI * f) * 1.63;
      const settle = Math.max(0, t - springCatchAt);
      spring.rotation.set(
        -Math.sin(f * Math.PI * 2) * 0.93,
        f * Math.PI * 4,
        Math.sin(f * Math.PI * 3) * 0.9 + Math.sin(settle * 19) * Math.exp(-settle * 3.8) * 0.3,
      );
      spring.scale.set(
        1,
        0.52 + Math.sin(Math.PI * f) * 0.75 + Math.sin(settle * 20) * Math.exp(-settle * 4) * 0.36,
        1,
      );
      const burst = (t - springLaunchAt) / 0.91;
      dust.forEach((grain, index) => {
        grain.visible = burst >= 0 && burst < 1;
        if (!grain.visible) return;
        const angle = index * 2.39996;
        const reach = burst * (0.36 + (index % 7) * 0.145);
        grain.position.set(
          Math.cos(angle) * reach,
          0.9 + burst * (0.8 + (index % 4) * 0.44) - burst * burst * 1.28,
          Math.sin(angle) * reach + 0.1,
        );
        grain.rotation.set(burst * index, burst * 2.6, angle);
        grain.material.opacity = (1 - burst) * 0.9;
      });
    },
  };
}
