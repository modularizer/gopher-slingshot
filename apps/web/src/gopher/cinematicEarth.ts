/** A relief-textured globe and atmospheric limb beneath the airborne camera. */
import {
  Color,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type Scene,
  type Texture,
} from "three";
import { fade, type CinematicLaunch } from "./cinematicFlight";
import { earthOrientation, flightSurface } from "./flightEarthFrame";
import type { FlightSurface } from "./engineFlightTrack";
import type { LaunchSceneId } from "./launchScenes";
import { gameStageAsset } from "./stageAssets";
import { flightEarthPreview } from "./flightEarthPreview";

export type GeographicFlight = CinematicLaunch & { scenery?: LaunchSceneId };
const radius = 33;
const studio: Record<LaunchSceneId, FlightSurface> = {
  forest: { latitudeDeg: 44, longitudeDeg: -122, azimuthDeg: 65 },
  street: { latitudeDeg: 40, longitudeDeg: -75, azimuthDeg: 60 },
  empire: { latitudeDeg: 40.75, longitudeDeg: -73.99, azimuthDeg: 67 },
  summit: { latitudeDeg: 46, longitudeDeg: 8, azimuthDeg: 55 },
};

/** Display geography after leaving the immediate launch surroundings. */
export function earthReveal(separation: number): number {
  return fade(0.35, 2.35, separation);
}

let earthMap: Promise<Texture> | undefined;
let previewMap: Promise<Texture> | undefined;

function setEarthColor(texture: Texture): Texture {
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function earthThumbnail(): Promise<Texture> {
  previewMap ??= new TextureLoader().loadAsync(flightEarthPreview).then(setEarthColor);
  return previewMap;
}

/** One decoded, shared globe; a replay never needs to wait for a provider or tile fetch. */
function earthTexture(): Promise<Texture> {
  earthMap ??= new TextureLoader()
    .loadAsync(gameStageAsset("launch-scenes/flight-earth.webp"))
    .then(setEarthColor)
    .catch((error: unknown) => {
      earthMap = undefined;
      throw error;
    });
  return earthMap;
}

export async function warmCinematicEarth(): Promise<void> {
  await Promise.all([earthThumbnail(), earthTexture()]);
}

function earthMaterial() {
  const uniforms = {
    relief: { value: null as Texture | null },
    mapped: { value: false },
    opacity: { value: 0 },
    light: { value: new Vector3(0.36, 0.73, 0.58).normalize() },
    air: { value: new Color("#4ca7ee") },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 coords;
      varying vec3 surfaceNormal, eye;
      void main() {
        coords = uv;
        vec4 point = modelMatrix * vec4(position, 1.);
        surfaceNormal = normalize(mat3(modelMatrix) * normal);
        eye = cameraPosition - point.xyz;
        gl_Position = projectionMatrix * viewMatrix * point;
      }`,
    fragmentShader: `
      uniform sampler2D relief;
      uniform bool mapped;
      uniform float opacity;
      uniform vec3 light, air;
      varying vec2 coords;
      varying vec3 surfaceNormal, eye;
      void main() {
        vec3 n = normalize(surfaceNormal);
        float daylight = smoothstep(-.35, .82, dot(n, light));
        float limb = pow(1. - clamp(dot(n, normalize(eye)), .0, 1.), 3.6);
        vec3 surface = mapped ? texture2D(relief, coords).rgb : vec3(.035, .15, .24);
        vec3 color = surface * mix(.55, 1.42, daylight);
        color = mix(color, air * mix(.43, 1., daylight), limb * .88);
        gl_FragColor = vec4(color, opacity);
        #include <colorspace_fragment>
      }`,
  });
  return { material, uniforms };
}

export function cinematicEarth(scene: Scene, input: GeographicFlight) {
  const { material, uniforms } = earthMaterial();
  const sphere = new Mesh(new SphereGeometry(radius, 60, 36), material);
  const align = earthOrientation();
  const origin = studio[input.scenery ?? "street"];
  let disposed = false;
  sphere.visible = false;
  sphere.renderOrder = -71; // Behind clouds and the subject; in front of the atmospheric backdrop.
  scene.add(sphere);
  void earthThumbnail().then(
    (thumbnail) => {
      if (disposed || uniforms.mapped.value) return;
      uniforms.relief.value = thumbnail;
      uniforms.mapped.value = true;
    },
    () => undefined,
  );
  void earthTexture().then(
    (map) => {
      if (disposed) return;
      uniforms.relief.value = map;
      uniforms.mapped.value = true;
    },
    (error: unknown) => {
      if (!disposed) console.debug("Earth texture unavailable in flight replay.", error);
    },
  );

  return {
    update(seconds: number, height: number, separation: number, subject: Vector3): number {
      const opacity = earthReveal(separation);
      sphere.visible = opacity > 0;
      if (!sphere.visible) return 0;
      const surface = input.track ? flightSurface(input.track, seconds) : undefined;
      const backdrop = surface ?? {
        ...origin,
        latitudeDeg: origin.latitudeDeg + seconds * 0.32,
        longitudeDeg: origin.longitudeDeg + seconds * 0.87,
      };
      align(backdrop, sphere.quaternion);
      const altitude = 2 + Math.min(25, Math.sqrt(Math.max(0, height)) * 1.55);
      sphere.position.copy(subject);
      sphere.position.y -= radius + altitude;
      uniforms.opacity.value = opacity;
      return opacity;
    },
    dispose(): void {
      disposed = true;
    },
  };
}
