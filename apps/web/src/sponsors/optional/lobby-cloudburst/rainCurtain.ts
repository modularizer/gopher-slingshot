/** Recovered single-draw volumetric downpour from the approved extended Cloudburst cut. */
import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from "three";

const vertexShader = /* glsl */ `
uniform float time;
uniform float flow;
varying float light;
varying vec2 fall;
varying float edge;
void main() {
  float seed = position.z;
  float gust = 0.23 + 0.09 * sin(time * 0.8 + seed * 4.0);
  float speed = 0.84 + fract(seed * 37.71) * 0.99;
  float f = fract(seed * 93.77 + time * speed);
  float range = 1.55 + fract(seed * 83.39) * 0.7;
  vec3 p = vec3(position.x + f * gust, 0.11 + range * (1.0 - f),
    position.y + f * (0.12 + 0.2 * sin(time * 0.76)));
  vec4 origin = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * origin;
  vec4 end = projectionMatrix * (modelViewMatrix * vec4(p + vec3(gust, -range, 0.15) * 0.05, 1.0));
  vec2 velocity = end.xy / end.w - gl_Position.xy / gl_Position.w;
  fall = normalize(velocity * vec2(1.61, 1.0));
  gl_PointSize = clamp((22.0 + 43.0 * fract(seed * 16.13)) / max(1.1, -origin.z), 3.0, 36.0);
  float visibleAt = fract(seed * 25.85);
  float density = smoothstep(visibleAt - 0.12, visibleAt + 0.08, flow);
  light = density * (0.17 + fract(seed * 8.54) * 0.45) *
    smoothstep(0.0, 0.11, f) * (1.0 - smoothstep(0.84, 1.0, f));
  edge = 0.48 + 0.5 * fract(seed * 94.13);
}
`;

const fragmentShader = /* glsl */ `
varying float light;
varying vec2 fall;
varying float edge;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  p.y = -p.y;
  float down = dot(p, fall);
  float across = dot(p, vec2(-fall.y, fall.x));
  float core = exp(-across * across * (280.0 + down * 290.0));
  float head = smoothstep(-0.48, 0.34, down) * (1.0 - smoothstep(0.34, 0.49, down));
  vec3 water = mix(vec3(0.30, 0.53, 0.66), vec3(0.73, 0.91, 0.95), edge);
  gl_FragColor = vec4(water, min(0.64, light * core * head));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function rainCurtain() {
  const seeds: number[] = [];
  for (let i = 0; i < 420; i++) {
    const across = (i * 0.61803398875) % 1;
    const deep = (i * 0.75487766625) % 1;
    seeds.push(-2.8 + across * 6.35, 0.55 + deep * 4.17, (i + 0.5) / 420);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(seeds, 3));
  const time = { value: 0 };
  const flow = { value: 0 };
  const material = new ShaderMaterial({
    uniforms: { time, flow },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  });
  const rain = new Points(geometry, material);
  rain.frustumCulled = false;
  rain.renderOrder = 8;
  return {
    rain,
    draw(t: number, density: number): void {
      time.value = t;
      flow.value = density;
      rain.visible = density > 0.004;
    },
    dispose(): void {
      rain.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
