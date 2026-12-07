/** Deterministic preview of the real rough-sea landing and helicopter with a deli-prop insert. */
import { prepareReplayGag } from "../optionalReplayGags";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Texture,
} from "three";
import { rotationForNorthU } from "../../panoramaNorth";
import { cinematicContactSeconds, fade } from "../../gopher/cinematicFlight";
import { loadGopher } from "../../gopher/gopherModel";
import { landingPhotoSurface } from "../../gopher/landingPhotoSurface";
import { oceanLandingImpact } from "../../gopher/oceanLandingImpact";
import { createOceanRescue, type OceanCameo } from "../../gopher/oceanRescue";
import { wildLandingBackdrop } from "../../gopher/wildLandingBackdrop";

export const rescueSplash = 0.52;

function foregroundWater(photo: Texture) {
  const clock = { value: 0 };
  const surface = new ShaderMaterial({
    uniforms: { time: clock, photo: { value: photo } },
    transparent: true,
    depthWrite: true,
    vertexShader: `
      uniform float time;
      varying vec3 eyePoint;
      varying vec3 stagePoint;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        float broad = sin(w.x * 1.9 + w.z * 2.4 + time * 2.25) * .033;
        float tight = cos(w.x * 4.7 - w.z * 3.2 - time * 2.6) * .013;
        w.y += (broad + tight) * (1. - smoothstep(3.,11.,length(w.xz)));
        eyePoint = cameraPosition-w.xyz;
        stagePoint = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float time;
      varying vec3 eyePoint;
      varying vec3 stagePoint;
      uniform sampler2D photo;
      float ocean(vec2 p) {
        return sin(p.x*2.9+p.y*2.1+time*2.4)*.036 + sin(p.x*4.8-p.y*3.7-time*2.8)*.021
          + cos(p.x*8.3+p.y*5.1+time*4.3)*.012;
      }
      void main() {
        vec2 p=stagePoint.xz;
        float base = ocean(p);
        vec2 ripple = vec2(ocean(p+vec2(.042,0.))-base,ocean(p+vec2(0.,.042))-base)/.042;
        vec3 normal = normalize(vec3(-ripple.x, 1., -ripple.y));
        vec3 ray=normalize(eyePoint);
        vec2 uv = vec2(.295 + p.x*.021 + ripple.x*.013,.231 - p.y*.020 + ripple.y*.013);
        vec3 col=texture2D(photo, clamp(uv, vec2(.075,.08), vec2(.53,.39))).rgb;
        float fresnel=pow(1. - clamp(dot(normal,ray),0.,1.),5.);
        float glint=pow(max(0.,dot(normalize(vec3(-.38,.79,.48)+ray),normal)),64.);
        col = mix(col * (1.02 + base*2.4), vec3(.12,.20,.27), fresnel*.24);
        col += vec3(.36,.42,.45) * glint*.16;
        float edge = 1. - smoothstep(3.3, 9.9, length(p));
        if (edge < .02) discard;
        gl_FragColor=vec4(col,edge);
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new PlaneGeometry(23, 23, 91, 91);
  const sea = new Mesh(geometry, surface);
  sea.rotation.x = -Math.PI / 2;
  sea.renderOrder = -48;
  return { sea, clock };
}

function isMesh(node: unknown): node is Mesh {
  return node instanceof Mesh;
}

function destroyGeometry(scene: Scene): void {
  const meshes = new Set<BufferGeometry>();
  const paint = new Set<Material>();
  scene.traverse((node) => {
    if (!isMesh(node)) return;
    meshes.add(node.geometry);
    if (Array.isArray(node.material)) for (const material of node.material) paint.add(material);
    else paint.add(node.material);
  });
  meshes.forEach((item) => {
    item.dispose();
  });
  paint.forEach((item) => {
    item.dispose();
  });
}

export async function mountRescueCameo(canvas: HTMLCanvasElement, cameo: OceanCameo = "sandwich") {
  await prepareReplayGag(cameo);
  const backdrop = wildLandingBackdrop("ocean");
  const [gopher, pano] = await Promise.all([
    loadGopher("classic", undefined, true),
    new TextureLoader().loadAsync(backdrop.href),
  ]);
  pano.colorSpace = SRGBColorSpace;
  pano.anisotropy = 6;
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.setSize(canvas.width, canvas.height, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.21;
  const camera = new PerspectiveCamera(41, canvas.width / canvas.height, 0.07, 130);
  const scene = new Scene();
  const realisticOcean = landingPhotoSurface(pano, rotationForNorthU(backdrop.northU ?? 0.25), 1.8);
  const bright = new DirectionalLight(0xf7e1c4, 2.37);
  bright.position.set(-4.5, 6.4, 5.7);
  const edge = new DirectionalLight(0xaddefb, 1.28);
  edge.position.set(4.7, 4.2, -5.9);
  const sea = foregroundWater(pano);
  scene.add(
    new AmbientLight(0xd3ebff, 0.29),
    new HemisphereLight(0xe4eef7, 0x575b62, 1.29),
    bright,
    edge,
    sea.sea,
    gopher.root,
  );
  const touchdown = new Vector3(0, 0.19, 0);
  const anchor = { point: new Vector3(0, 0, 0), rotationY: 0 };
  const spray = oceanLandingImpact(scene, touchdown);
  const rescue = createOceanRescue(scene, touchdown, { cameo });
  const target = new Vector3();

  return {
    duration: rescueSplash + rescue.duration + 0.86,
    draw(seconds: number): void {
      const t = seconds - rescueSplash;
      const fall = 1 - fade(-0.54, 0.07, t);
      const settle = fade(-0.02, 0.48, t);
      sea.clock.value = seconds;
      camera.position.set(-1.35, 1.38 + fall * 0.35, 4.45);
      camera.fov = 41;
      target.set(0, 0.35 + fall * 0.2, 0);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      gopher.root.position.set(-0.34 * fall, -0.038 - 0.354 * settle + fall * 1.65, -0.11 * fall);
      gopher.root.rotation.set(-0.85 * fall, -0.21, 0.25 * fall);
      gopher.pose("Crash", 0.22 + 0.71 * fade(-0.48, 0.33, t), {
        clip: "Tumble",
        progress: 0.42 + 0.24 * fade(-0.5, -0.02, t),
        weight: fall,
      });
      rescue.update(t, gopher, camera);
      spray(cinematicContactSeconds + t);
      realisticOcean.paint(scene, camera, 1, gopher.root.position, anchor, true);
      renderer.render(scene, camera);
    },
    dispose(): void {
      rescue.dispose();
      realisticOcean.dispose();
      pano.dispose();
      gopher.root.removeFromParent();
      gopher.dispose();
      destroyGeometry(scene);
      renderer.dispose();
    },
  };
}
