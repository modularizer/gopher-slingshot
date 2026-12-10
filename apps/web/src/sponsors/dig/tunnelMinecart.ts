/** Jerry overtakes a rattling ore cart, which promptly spills its cargo in surprise. */
import {
  BoxGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  CylinderGeometry,
  type Vector3,
} from "three";
import { tunnelFade } from "../../gopher/cinematicTunnelPath";

export function createTunnelMinecart(parent: Group) {
  const root = new Group();
  root.name = "Runaway tunnel minecart";
  root.visible = false;
  const cart = new Group();
  const bed = new BoxGeometry(1, 1, 1);
  const cylinder = new CylinderGeometry(0.19, 0.19, 0.13, 12);
  const chunk = new DodecahedronGeometry(0.13);
  const iron = new MeshStandardMaterial({ color: 0x3f494d, metalness: 0.75, roughness: 0.44 });
  const copper = new MeshStandardMaterial({ color: 0xb17436, metalness: 0.5, roughness: 0.52 });
  const ore = new MeshStandardMaterial({ color: 0xb37d55, roughness: 0.8 });
  const lamp = new MeshBasicMaterial({ color: 0xffcd64 });
  const box = (into: Group, material: typeof iron | typeof lamp, size: number[], at: number[]) => {
    const mesh = new Mesh(bed, material);
    mesh.scale.fromArray(size);
    mesh.position.fromArray(at);
    into.add(mesh);
  };
  box(cart, iron, [0.57, 0.14, 0.78], [0, 0.35, 0]);
  for (const side of [-1, 1]) {
    box(cart, copper, [0.07, 0.29, 0.8], [side * 0.29, 0.52, 0]);
    box(cart, copper, [0.61, 0.27, 0.07], [0, 0.52, side * 0.36]);
    for (const z of [-0.24, 0.24]) {
      const wheel = new Mesh(cylinder, iron);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.33, 0.23, z);
      cart.add(wheel);
    }
    box(root, iron, [0.035, 0.04, 2.55], [side * 0.31, 0.055, 0]);
  }
  for (let i = -4; i <= 4; i++) box(root, copper, [0.82, 0.045, 0.06], [0, 0.025, 0.28 * i]);
  box(cart, lamp, [0.16, 0.11, 0.05], [0, 0.55, 0.43]);
  const rocks = Array.from({ length: 6 }, (_, i) => {
    const mesh = new Mesh(chunk, ore);
    mesh.scale.setScalar(0.7 + 0.1 * i);
    cart.add(mesh);
    return mesh;
  });
  root.add(cart);
  parent.add(root);
  return {
    update(seconds: number, anchor: Vector3, direction: Vector3): void {
      root.visible = seconds >= -0.95 && seconds <= 1.18;
      if (!root.visible) return;
      root.position.set(anchor.x - 0.89, anchor.y - 0.53, anchor.z + 0.05);
      root.rotation.y = Math.atan2(-direction.x, -direction.z);
      const surprise = tunnelFade(0.04, 0.2, seconds) * (1 - tunnelFade(0.22, 0.72, seconds));
      const pass = tunnelFade(-0.82, 1.1, seconds);
      cart.position.z = 0.96 - 1.84 * pass;
      cart.position.y = 0.018 * Math.sin(seconds * 35) + 0.07 * surprise;
      cart.rotation.z = 0.24 * surprise;
      rocks.forEach((rock, index) => {
        const toss = Math.max(0, seconds - 0.12 - index * 0.026);
        const spill = Math.max(0, 1.7 * toss - 2.4 * toss * toss);
        rock.position.set(
          ((index % 3) - 1) * 0.128 + toss * (0.13 + index * 0.11),
          0.62 + (index % 2) * 0.055 + spill,
          (index < 3 ? 0.14 : -0.13) + 0.175 * toss,
        );
        rock.rotation.set(index + toss * 4, -index + toss * 6, toss * 3);
      });
    },
    dispose(): void {
      root.removeFromParent();
      for (const resource of [bed, cylinder, chunk, iron, copper, ore, lamp]) resource.dispose();
    },
  };
}
