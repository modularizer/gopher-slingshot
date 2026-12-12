/** Condensation lives on the viewfinder; a moving paw clears the fog from left to right. */
import { Mesh, PlaneGeometry, ShaderMaterial, type Scene } from "three";

export function globeLandingLens(scene: Scene) {
  const uniforms = { amount: { value: 0 }, wipe: { value: 0 }, time: { value: 0 } };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms,
    vertexShader: `
      varying vec2 lensUV;
      void main() {
        lensUV = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 lensUV;
      uniform float amount, wipe, time;
      float rand(vec2 v) {
        return fract(sin(dot(v, vec2(127.1,311.7))) * 43758.5453);
      }
      void main() {
        vec2 p = lensUV;
        float wiped = smoothstep(wipe * 1.44 - .28, wipe * 1.44 - .11, p.x + .18 * (p.y - .5));
        wiped = mix(1., wiped, smoothstep(.0,.17,wipe));
        float cloud = .49 + .12 * cos(11. * p.x - 7. * p.y) +
          .09 * sin(15. * p.y + time * .19) + .09 * cos(18. * length(p - vec2(.51,.46)));
        vec2 cell = p * vec2(34., 28.);
        vec2 i = floor(cell);
        vec2 uv = fract(cell) - vec2(.5);
        float random = rand(i);
        float d = length(uv * vec2(1., .63) + vec2(.14 * sin(random * 8.), 0.));
        float grain = (1. - smoothstep(.02, .10, d)) * step(.75, random);
        float opacity = clamp(amount * (cloud + grain * .26) * wiped, 0., .81);
        gl_FragColor = vec4(mix(vec3(.78,.86,.84), vec3(.96,.93,.84), grain), opacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const plate = new Mesh(new PlaneGeometry(2, 2), material);
  plate.frustumCulled = false;
  plate.renderOrder = 950;
  plate.visible = false;
  scene.add(plate);
  return {
    draw(amount: number, wipe: number, time: number) {
      plate.visible = amount > 0;
      uniforms.amount.value = amount;
      uniforms.wipe.value = wipe;
      uniforms.time.value = time;
    },
    dispose() {
      plate.removeFromParent();
      plate.geometry.dispose();
      material.dispose();
    },
  };
}
