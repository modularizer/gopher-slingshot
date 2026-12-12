/** A cohesive miniature coast behind the prize chair, made from a sky and 3D shore planes. */
import { CanvasTexture, Group, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace } from "three";

function beachSky(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 300;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not paint vacation sky");
  const sky = context.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, "#438da8");
  sky.addColorStop(0.46, "#98d4d2");
  sky.addColorStop(0.79, "#ffe3a4");
  sky.addColorStop(1, "#fcdba1");
  context.fillStyle = sky;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const sun = context.createRadialGradient(376, 82, 6, 376, 82, 100);
  sun.addColorStop(0, "#fff8cf");
  sun.addColorStop(0.2, "#fff6bb");
  sun.addColorStop(0.22, "#ffebaf77");
  sun.addColorStop(1, "#fff0b300");
  context.fillStyle = sun;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fff8dd75";
  for (const [x, y, width] of [
    [63, 95, 46],
    [164, 132, 72],
    [224, 77, 36],
  ]) {
    if (x === undefined || y === undefined || width === undefined) continue;
    context.beginPath();
    context.ellipse(x, y, width, 3.2, -0.03, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Golden ground, wet sand, foam and turquoise water meet along a drifting shoreline. */
export function vacationBackdrop() {
  const root = new Group();
  const sky = beachSky();
  const time = { value: 0 };
  const material = new ShaderMaterial({
    uniforms: { time },
    vertexShader: `
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 world;
      uniform float time;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 p = world.xz;
        float shore = p.y + 1.62 + .28 * sin(p.x * 1.4) + .10 * sin(p.x * 4.2 - time * 1.2);
        float grain = hash(floor(p * 96.));
        vec3 dry = mix(vec3(.80,.58,.32), vec3(.91,.70,.43), grain);
        vec3 wet = vec3(.59,.42,.23);
        vec3 sea = mix(vec3(.04,.43,.47), vec3(.13,.68,.63), smoothstep(-3., 0., shore));
        float wave = p.y * 18.0 + 2.6 * sin(p.x * 2.8) - time * 2.4;
        float ripple = pow(.5 + .5 * sin(wave), 10.);
        float rippleAA = max(0., 1. - fwidth(wave));
        sea += .14 * ripple * rippleAA * smoothstep(-6., -.38, shore);
        vec3 foam = vec3(.79,.95,.81);
        float broken = .059 + .034 * sin(p.x * 22. + time * 4.) + .010 * grain;
        sea = mix(sea, foam, 1. - smoothstep(broken, broken + .06, abs(shore)));
        vec3 sand = mix(wet, dry, smoothstep(.04,.39,shore));
        vec3 finalColor = mix(sea, sand, smoothstep(-.018,.023,shore));
        finalColor = mix(finalColor, vec3(.49,.76,.72), smoothstep(4., 19., -p.y) * .78);
        gl_FragColor = vec4(finalColor, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const floor = new Mesh(new PlaneGeometry(68, 68), material);
  floor.position.set(0, -0.11, -20);
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);
  return { root, sky, time };
}
