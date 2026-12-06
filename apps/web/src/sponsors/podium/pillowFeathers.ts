/** Tiny feather silhouettes scatter from the contact point, then flutter down and disappear. */
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  type Scene,
  type Vector3,
} from "three";

function featherShape(): BufferGeometry {
  const feather = new BufferGeometry();
  const vertices = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10;
    const b = (i + 1) / 10;
    const mid = (a + b) / 2;
    const width = 0.33 * Math.sin(Math.PI * mid) ** 1.3;
    const curl = 0.21 * mid ** 2;
    vertices.push(0, a, curl, width, mid, curl, 0, b, curl);
    vertices.push(0, a, curl, 0, b, curl, -width * 0.83, mid + 0.025, curl);
  }
  feather.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  return feather;
}

export function pillowFeathers(scene: Scene) {
  const geometry = featherShape();
  const material = new MeshBasicMaterial({ color: 0xffeed5, side: DoubleSide });
  const burst = new InstancedMesh(geometry, material, 17);
  const prop = new Object3D();
  burst.name = "Pillow bonk feather pop";
  burst.frustumCulled = false;
  burst.visible = false;
  scene.add(burst);
  return {
    update(age: number, at: Vector3): void {
      burst.visible = age >= 0 && age < 0.91;
      if (!burst.visible) return;
      for (let i = 0; i < burst.count; i++) {
        const angle = i * 2.399963;
        const phase = ((i * 13) % 17) / 17;
        const travel = (1 - Math.exp(-6 * age)) * (0.13 + phase * 0.49) + age * 0.11;
        const rise = age * (1.02 + phase * 1.48) - age * age * 1.76;
        const size = (0.052 + phase * 0.085) * Math.min(1, (0.91 - age) / 0.25);
        prop.position.copy(at).addScaledVector(prop.up, rise);
        prop.position.x += Math.cos(angle) * travel + 0.048 * Math.sin(phase * 4 + age * 12);
        prop.position.z += Math.sin(angle) * travel;
        prop.rotation.set(angle + age * 5, age * (2 + phase * 6), angle * 2 - age * 4);
        prop.scale.setScalar(size);
        prop.updateMatrix();
        burst.setMatrixAt(i, prop.matrix);
      }
      burst.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      burst.removeFromParent();
      burst.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
