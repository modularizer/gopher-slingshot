/** A contact-timed spray crown, ballistic droplets and spreading rings of foam. */
import {
  Color,
  Group,
  SphereGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  ShaderMaterial,
  Vector3,
  type Scene,
} from "three";
import { cinematicContactSeconds, cinemaRandom, fade } from "./cinematicFlight";

function foamRipple(root: Group, offset: number) {
  const paint = new ShaderMaterial({
    uniforms: {
      amount: { value: 0 },
      phase: { value: offset },
    },
    vertexShader: `
      varying vec2 localPoint;
      void main() {
        localPoint = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 localPoint;
      uniform float amount, phase;
      void main() {
        float radius = length(localPoint);
        float angle = atan(localPoint.y, localPoint.x);
        float swell = sin(13. * angle + phase) * .025 + sin(23. * angle - phase) * .014;
        float band = smoothstep(.78, .89, radius + swell) *
          (1. - smoothstep(.92, 1., radius + swell));
        float grain = .75 + .25 * sin(angle * 51. + phase) * sin(angle * 19. - phase);
        gl_FragColor = vec4(mix(vec3(.20,.72,.83),vec3(.76,.96,1.),band), amount * band * grain);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const ring = new Mesh(new RingGeometry(0.74, 1.035, 72), paint);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = offset * 0.003;
  ring.renderOrder = 3;
  root.add(ring);
  return ring;
}

function dropletSpray(root: Group) {
  const random = cinemaRandom(5193);
  const drops = Array.from({ length: 112 }, (_, i) => {
    const angle = random() * Math.PI * 2;
    const sheet = i < 47;
    return {
      x: Math.cos(angle),
      z: Math.sin(angle),
      travel: (sheet ? 1.2 : 0.5) + random() * 2.4,
      rise: (sheet ? 2.0 : 2.5) + random() * (sheet ? 1.8 : 3.2),
      delay: sheet ? random() * 0.045 : 0.02 + random() * 0.12,
      width: (sheet ? 0.036 : 0.018) + random() * (sheet ? 0.04 : 0.024),
      length: (sheet ? 0.085 : 0.04) + random() * (sheet ? 0.2 : 0.14),
    };
  });
  const spray = new InstancedMesh(
    new SphereGeometry(1, 8, 6),
    new MeshStandardMaterial({
      color: 0xf4fcff,
      roughness: 0.24,
      metalness: 0.02,
      emissive: 0x3a6276,
      emissiveIntensity: 0.35,
      transparent: true,
      depthWrite: false,
    }),
    drops.length,
  );
  const white = new Color(0xeefeff);
  const blue = new Color(0x6fc2dc);
  const tint = new Color();
  drops.forEach((_, index) => {
    spray.setColorAt(index, tint.copy(white).lerp(blue, random() * 0.85));
  });
  spray.frustumCulled = false;
  spray.renderOrder = 4;
  root.add(spray);
  const motion = new Vector3();
  const up = new Vector3(0, 1, 0);
  const transform = new Object3D();
  return (elapsed: number): void => {
    spray.visible = elapsed < 0.95;
    if (!spray.visible) return;
    spray.material.opacity = 0.78 * (1 - fade(0.5, 0.95, elapsed));
    drops.forEach(({ x, z, travel, rise, delay, width, length }, index) => {
      const age = Math.max(0, elapsed - delay);
      const altitude = age * (rise - age * 5.6);
      const reveal = fade(0, 0.038, age) * fade(0, 0.045, altitude);
      const spread = age * travel + 0.045;
      transform.position.set(x * spread, Math.max(0.01, altitude), z * spread);
      motion.set(x * travel, rise - age * 11.2, z * travel).normalize();
      transform.quaternion.setFromUnitVectors(up, motion);
      transform.scale.set(width * reveal * 0.66, length * reveal * 0.73, width * reveal * 0.66);
      transform.updateMatrix();
      spray.setMatrixAt(index, transform.matrix);
    });
    spray.instanceMatrix.needsUpdate = true;
  };
}

export function oceanLandingImpact(scene: Scene, touchdown: Vector3) {
  const root = new Group();
  root.name = "Ocean impact spray and foam";
  root.position.set(touchdown.x, touchdown.y - 0.165, touchdown.z);
  root.visible = false;
  const rims = Array.from({ length: 3 }, (_, i) => foamRipple(root, i));
  const spray = dropletSpray(root);
  scene.add(root);

  return (seconds: number): void => {
    const elapsed = seconds - cinematicContactSeconds;
    root.visible = elapsed >= 0 && elapsed < 1.45;
    if (!root.visible) return;
    spray(elapsed);
    rims.forEach((rim, i) => {
      const age = Math.max(0, elapsed - i * 0.13);
      rim.scale.set(0.18 + age * 2.2, 0.16 + age * 1.92, 1);
      const foam = rim.material.uniforms.amount;
      if (foam) {
        const rise = i === 0 ? 0.24 + 0.76 * fade(0, 0.05, age) : fade(0, 0.05, age);
        foam.value = (0.9 - 0.18 * i) * rise * (1 - fade(0.32, 1.3 - i * 0.13, age));
      }
    });
  };
}
