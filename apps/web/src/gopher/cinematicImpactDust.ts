/** Cosmetic dust from the point of first contact. */
import {
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  type Scene,
  type Vector3,
} from "three";
import { cinemaRandom, cinematicContactSeconds, fade } from "./cinematicFlight";

export function impactDust(scene: Scene, point: Vector3): (seconds: number) => void {
  const root = new Group();
  root.name = "Impact dust";
  root.position.copy(point);
  root.position.y -= 0.11;
  const random = cinemaRandom(111);
  const shapes = new IcosahedronGeometry(1, 0);
  const motes = Array.from({ length: 31 }, (_, i) => {
    const paint = new MeshStandardMaterial({
      color: new Color(0xdeba90).lerp(new Color(0x6a6a53), random() * 0.6),
      transparent: true,
      opacity: 0,
      roughness: 1,
      depthWrite: false,
    });
    const mesh = new Mesh(shapes, paint);
    root.add(mesh);
    return {
      mesh,
      paint,
      theta: i * 2.399,
      speed: 0.4 + random() * 3.2,
      size: 0.045 + random() * 0.14,
    };
  });
  root.visible = false;
  scene.add(root);
  return (seconds) => {
    const age = seconds - cinematicContactSeconds;
    root.visible = age >= 0 && age < 1.42;
    if (!root.visible) return;
    for (const { mesh, paint, theta, speed, size } of motes) {
      const span = speed * age;
      mesh.position.set(
        Math.cos(theta) * span,
        0.25 + speed * 0.7 * age - age ** 2 * 0.55,
        Math.sin(theta) * span,
      );
      mesh.scale.setScalar(size * (0.8 + age * 1.4));
      paint.opacity = 0.62 * (1 - fade(0.16, 1.42, age));
    }
  };
}
