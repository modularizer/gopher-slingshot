/** A compact visual splash at the scored water contact, never a physics modification. */
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  RingGeometry,
  type Scene,
  type Vector3,
} from "three";
import { cinematicContactSeconds, cinemaRandom, fade } from "./cinematicFlight";

export function oceanLandingImpact(scene: Scene, touchdown: Vector3) {
  const root = new Group();
  root.position.set(touchdown.x, touchdown.y - 0.165, touchdown.z);
  root.visible = false;
  const rim = new Mesh(
    new RingGeometry(0.72, 1, 42),
    new MeshBasicMaterial({
      color: 0xc6edf4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  rim.rotation.x = -Math.PI / 2;
  rim.renderOrder = 3;
  const random = cinemaRandom(5193);
  const drops = Array.from({ length: 66 }, () => ({
    angle: random() * Math.PI * 2,
    travel: 0.4 + random() * 3.15,
    rise: 1.2 + random() * 3,
    delay: random() * 0.073,
  }));
  const coordinates = new Float32BufferAttribute(new Float32Array(drops.length * 3), 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", coordinates);
  const spray = new Points(
    geometry,
    new PointsMaterial({
      color: 0xc1f0f6,
      size: 0.062,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  spray.frustumCulled = false;
  spray.renderOrder = 3;
  root.add(rim, spray);
  scene.add(root);

  return (seconds: number): void => {
    const elapsed = seconds - cinematicContactSeconds;
    root.visible = elapsed >= 0 && elapsed < 1.45;
    if (!root.visible) return;
    rim.scale.setScalar(0.22 + elapsed * 2.28);
    rim.material.opacity = 0.62 * (1 - fade(0.38, 1.45, elapsed));
    spray.material.opacity = fade(0, 0.06, elapsed) * (1 - fade(0.4, 0.96, elapsed));
    drops.forEach(({ angle, travel, rise, delay }, index) => {
      const age = Math.max(0, elapsed - delay);
      const arc = Math.max(-0.09, age * rise - age ** 2 * 5.15);
      coordinates.setXYZ(
        index,
        Math.cos(angle) * age * travel,
        arc,
        Math.sin(angle) * age * travel,
      );
    });
    coordinates.needsUpdate = true;
  };
}
