/** Recovered soft layered storm bank from the 12-second Cloudburst cut. */
import { DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from "three";

const vert = /* glsl */ `
varying vec2 coord;
void main() {
  coord = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const frag = /* glsl */ `
uniform float time;
uniform float opacity;
uniform float depth;
varying vec2 coord;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 uv) {
  vec2 i = floor(uv), f = fract(uv);
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) {
  return noise(p) * 0.54 + noise(p * 2.11) * 0.25 +
    noise(p * 4.23) * 0.13 + noise(p * 8.37) * 0.064;
}
void main() {
  vec2 p = coord * 2.0 - 1.0;
  vec2 cell = vec2(p.x * 5.7 - time * (0.14 + depth * 0.03), p.y * 2.05 + depth * 3.1);
  float billows = cloud(cell);
  float lumps = cloud(cell * 0.57 + vec2(2.0, 5.6));
  float taper = pow(abs(p.x) * 1.06, 4.0) + pow(abs(p.y) * 1.04, 2.8);
  float field = billows + lumps * 0.2 - taper * 0.59;
  float alpha = smoothstep(0.205, 0.535, field) * opacity *
    (1.0 - smoothstep(0.76, 1.0, max(abs(p.x), abs(p.y))));
  float volume = clamp(billows * 0.77 + p.y * 0.38 + lumps * 0.17, 0.0, 1.0);
  vec3 underside = vec3(0.031, 0.048, 0.075);
  vec3 silver = vec3(0.35, 0.44, 0.52);
  vec3 color = mix(underside, silver, smoothstep(0.27, 0.89, volume));
  color += vec3(0.015, 0.023, 0.025) * depth;
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function stormBank() {
  const root = new Group();
  const geometry = new PlaneGeometry(1, 1);
  const layers = Array.from({ length: 3 }, (_, i) => {
    const time = { value: 0 };
    const opacity = { value: 0 };
    const material = new ShaderMaterial({
      uniforms: { time, opacity, depth: { value: i * 0.53 } },
      vertexShader: vert,
      fragmentShader: frag,
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
    });
    const layer = new Mesh(geometry, material);
    layer.scale.set(6.5 - i * 0.77, 1.03 - i * 0.11, 1);
    layer.position.set(0.37 - i * 0.17, 2.04 + i * 0.13, 1.55 + i * 0.48);
    layer.rotation.x = -0.13;
    layer.renderOrder = i + 1;
    root.add(layer);
    return { layer, time, opacity };
  });
  return {
    root,
    draw(t: number, cover: number): void {
      root.visible = cover > 0.005;
      root.position.set(2.3 * (1 - cover) - t * 0.037, 0.14 * (1 - cover), 0);
      for (const [i, layer] of layers.entries()) {
        layer.time.value = t;
        layer.opacity.value = cover * (i === 1 ? 0.92 : 0.68);
      }
    },
    dispose(): void {
      root.removeFromParent();
      geometry.dispose();
      for (const { layer } of layers) layer.material.dispose();
    },
  };
}
