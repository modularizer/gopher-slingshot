/** Soft, camera-facing ribbons following the actual animated path, not detached placeholders. */
import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  type Group,
  Mesh,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  Vector3,
} from "three";
import { fade } from "./cinematicFlight";

const ribbons = [
  { color: 0x4fffe7, halfWidth: 0.154, delay: 0.049, length: 0.82 },
  { color: 0x70aaff, halfWidth: 0.101, delay: 0.067, length: 1.0 },
  { color: 0xda9bff, halfWidth: 0.083, delay: 0.096, length: 0.66 },
] as const;
const divisions = 36;

function makeRibbon(tint: number) {
  const pos = new Float32BufferAttribute(new Float32Array((divisions + 1) * 6), 3);
  pos.setUsage(DynamicDrawUsage);
  const uv = new Float32Array((divisions + 1) * 4);
  const triangles: number[] = [];
  for (let i = 0; i <= divisions; i++) {
    uv.set([i / divisions, 0, i / divisions, 1], i * 4);
    if (i < divisions) {
      const a = i * 2;
      triangles.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", pos);
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  const uniforms = {
    shade: { value: new Color(tint) },
    alpha: { value: 0 },
    seconds: { value: 0 },
  };
  const paint = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
    vertexShader: `
      varying vec2 coordinates;
      void main() {
        coordinates = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 coordinates;
      uniform vec3 shade;
      uniform float alpha, seconds;
      void main() {
        float across = abs(2.0 * coordinates.y - 1.0);
        float edge = exp(-across * across * 6.5) * (1.0 - smoothstep(.64, 1., across));
        float lengthFade = (1.0 - coordinates.x) * smoothstep(0., .13, coordinates.x);
        float shimmer = .76 + .24 * sin(coordinates.x * 14. - seconds * 8.);
        vec3 color = mix(shade, vec3(.66, .97, 1.), (1.-across) * .33);
        gl_FragColor = vec4(color, alpha * edge * lengthFade * shimmer);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, paint);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, geometry, paint, pos, uniforms };
}

/** Sample three translucent, fraying wakes behind the visible trajectory. */
export function createNeonTrail(
  scene: Scene | Group,
  sample: (time: number, out: Vector3) => void,
) {
  const strands = ribbons.map((style) => {
    const art = makeRibbon(style.color);
    scene.add(art.mesh);
    return { ...style, ...art };
  });
  const p = new Vector3();
  const ahead = new Vector3();
  const along = new Vector3();
  const sight = new Vector3();
  const axis = new Vector3();
  return {
    update(time: number, camera: PerspectiveCamera, intensity = 1): void {
      const show = fade(0.04, 0.24, time) * intensity;
      strands.forEach((strand, track) => {
        strand.mesh.visible = show > 0.005;
        if (!strand.mesh.visible) return;
        strand.uniforms.alpha.value = show * (track === 0 ? 0.66 : 0.48);
        strand.uniforms.seconds.value = time;
        for (let i = 0; i <= divisions; i++) {
          const u = i / divisions;
          const t = Math.max(0, time - strand.delay - u * strand.length);
          sample(t, p);
          sample(t + 0.012, ahead);
          along.subVectors(ahead, p).normalize();
          sight.subVectors(camera.position, p).normalize();
          axis.crossVectors(along, sight);
          if (axis.lengthSq() < 0.0001) axis.set(1, 0, 0);
          else axis.normalize();
          const wave =
            (track - 1) * (0.12 + u * 0.15) +
            Math.sin(u * 14 + time * 4 + track * 2.1) * u * (0.06 + track * 0.028);
          p.addScaledVector(axis, wave);
          p.y += (track - 1) * 0.065 - u * u * 0.08 + 0.19;
          const width = strand.halfWidth * (1 - u * 0.73);
          strand.pos.setXYZ(
            i * 2,
            p.x - axis.x * width,
            p.y - axis.y * width,
            p.z - axis.z * width,
          );
          strand.pos.setXYZ(
            i * 2 + 1,
            p.x + axis.x * width,
            p.y + axis.y * width,
            p.z + axis.z * width,
          );
        }
        strand.pos.needsUpdate = true;
      });
    },
    hide(): void {
      strands.forEach(({ mesh }) => {
        mesh.visible = false;
      });
    },
    dispose(): void {
      strands.forEach(({ mesh, geometry, paint }) => {
        scene.remove(mesh);
        geometry.dispose();
        paint.dispose();
      });
    },
  };
}
