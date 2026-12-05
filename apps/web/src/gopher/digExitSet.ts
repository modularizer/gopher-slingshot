/** Keep a physical tunnel mouth when the cutaway gives way to the exterior landscape. */
import {
  CircleGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  RingGeometry,
  Shape,
  ShapeGeometry,
} from "three";
import { tunnelPopSeconds, type TunnelRoute } from "./cinematicTunnelPath";
import { districtName } from "./replayArrivalPhoto";
import type { WildTerrain } from "./wildLandingTerrain";

const soilColors = {
  forest: 0x536745,
  dry: 0xa58661,
  open: 0x7a884b,
  mountain: 0x77746f,
  snow: 0xd2e0e7,
  ocean: 0x6e7661,
} satisfies Record<WildTerrain, number>;

function oval(path: Path, x: number, y: number, r: number, reverse = false): void {
  const count = r > 2 ? 52 : 36;
  for (let i = 0; i <= count; i++) {
    const angle = ((Math.PI * 2 * i) / count) * (reverse ? -1 : 1);
    const rim = r * (1 + (r < 1 ? Math.sin(4 * angle) * 0.056 : 0));
    const u = x + rim * Math.cos(angle);
    const v = y + rim * Math.sin(angle);
    if (i === 0) path.moveTo(u, v);
    else path.lineTo(u, v);
  }
  path.closePath();
}

export function createDigExitSet(route: TunnelRoute, terrain: WildTerrain) {
  const root = new Group();
  root.name = "Exterior exit and permanent dug opening";
  const ground = new Group();
  ground.name = districtName;
  const { x, y, z } = route.exit;
  const shape = new Shape();
  oval(shape, x, -z, 72);
  const hole = new Path();
  oval(hole, x, -z, 0.5, true);
  shape.holes.push(hole);
  const dirt = new Color(soilColors[terrain]);
  const floor = new Mesh(new ShapeGeometry(shape), new MeshStandardMaterial({ color: dirt }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = y;
  ground.add(floor);
  root.add(ground);

  const depth = new Mesh(new CircleGeometry(0.52, 35), new MeshBasicMaterial({ color: 0x211b1a }));
  depth.rotation.x = -Math.PI / 2;
  depth.position.set(x, y - 0.105, z);
  root.add(depth);
  const rim = new Mesh(
    new RingGeometry(0.46, 0.56, 36),
    new MeshStandardMaterial({ color: dirt.clone().lerp(new Color(0x574231), 0.61) }),
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(x, y + 0.016, z);
  root.add(rim);

  const clod = new IcosahedronGeometry(1, 0);
  const coat = new MeshStandardMaterial({ color: dirt.clone().lerp(new Color(0x71513a), 0.62) });
  for (let i = 0; i < 18; i++) {
    const theta = i * 2.399;
    const r = 0.54 + (i % 5) * 0.04;
    const bit = new Mesh(clod, coat);
    const size = 0.029 + (i % 7) * 0.009;
    bit.scale.set(size * 1.35, size * 0.59, size);
    bit.position.set(x + Math.cos(theta) * r, y + size * 0.12, z + Math.sin(theta) * r);
    bit.rotation.y = theta;
    root.add(bit);
  }
  root.visible = false;
  return {
    root,
    update(seconds: number): boolean {
      root.visible = seconds >= tunnelPopSeconds + 0.075;
      return root.visible;
    },
  };
}
