/** A moody green saucer with a gold seam and the familiar orange rescue ring. */
import {
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from "three";

function part<G extends BufferGeometry, M extends Material>(
  group: Group,
  geometry: G,
  material: M,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

export function saucerArt() {
  const shell = new Group();
  const sphere = new SphereGeometry(1, 36, 16);
  const steel = new MeshStandardMaterial({
    color: "#194346",
    roughness: 0.36,
    metalness: 0.64,
    emissive: "#041a20",
  });
  const dome = new MeshStandardMaterial({
    color: "#296566",
    roughness: 0.19,
    metalness: 0.37,
    emissive: "#165458",
    emissiveIntensity: 0.6,
  });
  const brass = new MeshStandardMaterial({
    color: "#cca86b",
    roughness: 0.4,
    metalness: 0.32,
    emissive: "#3a2920",
  });
  const cyan = new MeshBasicMaterial({ color: "#8cffdf" });
  const body = part(shell, sphere, steel);
  body.scale.set(1.75, 0.38, 1.75);
  const cabin = part(shell, sphere, dome, 0, 0.3, 0);
  cabin.scale.set(0.68, 0.66, 0.68);
  const rim = part(shell, new TorusGeometry(1.65, 0.055, 10, 56), brass, 0, 0.085, 0);
  rim.rotation.x = Math.PI / 2;
  const hatch = part(shell, new CylinderGeometry(0.58, 0.53, 0.14, 28), steel, 0, -0.35, 0);
  const belly = part(shell, new TorusGeometry(0.49, 0.033, 9, 34), cyan, 0, -0.432, 0);
  belly.rotation.x = Math.PI / 2;
  const tip = part(shell, new TorusGeometry(0.21, 0.027, 7, 24), cyan, 0, -0.438, 0);
  tip.rotation.x = Math.PI / 2;
  for (let index = 0; index < 12; index++) {
    const phase = (index * Math.PI) / 6;
    const light = part(shell, sphere, cyan, 1.64 * Math.cos(phase), -0.07, 1.64 * Math.sin(phase));
    light.scale.setScalar(0.026);
  }
  const light = new PointLight("#76f0d2", 0, 6, 1.7);
  light.position.set(0, -0.64, 0);
  shell.add(light);
  return { shell, light, hatch, belly };
}

export function rescueFloat() {
  const root = new Group();
  const orange = new MeshStandardMaterial({
    color: "#f59143",
    roughness: 0.48,
    emissive: "#4d220e",
  });
  const ivory = new MeshStandardMaterial({ color: "#fff4e6", roughness: 0.57 });
  const ring = part(root, new TorusGeometry(0.57, 0.114, 12, 38), orange);
  ring.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const sash = part(root, new TorusGeometry(0.57, 0.118, 10, 6, 0.36), ivory);
    sash.rotation.set(-Math.PI / 2, 0, (i * Math.PI) / 2);
  }
  return root;
}

export function tractorBeam() {
  const uniforms = { t: { value: 0 }, light: { value: 0 } };
  const shader = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 p;
      uniform float t;
      uniform float light;
      void main() {
        float axial = smoothstep(0., .1, p.y) * (1. - smoothstep(.76, 1., p.y));
        float scan = .63 + .37 * sin(p.y * 57. - t * 17.);
        float filaments = .72 + .28 * sin(p.x * 70. + p.y * 18. + t * 2.);
        gl_FragColor = vec4(.18, .82, .68, axial * scan * filaments * light * .29);
        #include <colorspace_fragment>
      }
    `,
  });
  const beam = new Mesh(new CylinderGeometry(0.33, 1.1, 1, 36, 8, true), shader);
  beam.renderOrder = 3;
  return { beam, uniforms };
}
