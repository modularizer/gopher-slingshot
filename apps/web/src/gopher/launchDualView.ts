/** Two synchronized views from one scene, one animation update and one WebGL context. */
import {
  Color,
  HalfFloatType,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene as ThreeScene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three";
import { createAimSightline } from "./aimSightline";
import { launchViewBasis, launchViewLabel } from "./launchViewGeometry";
import { manualLookDirection, orthogonalSideDirection } from "./manualAimCamera";
import type { LaunchViewing, RearView } from "./useLaunchView";
import { insetQuality, isCompactCanvas } from "./renderBudget";

const worldUp = new Vector3(0, 1, 0);

function cameras(
  cam: PerspectiveCamera,
  focus: Vector3,
  source: PerspectiveCamera,
  distance: number,
  elevation: number,
  other: boolean,
  roll: number,
  aspect: number,
  yaw: number,
): void {
  const { eye, up } = launchViewBasis(elevation, other);
  cam.position
    .set(...eye)
    .applyAxisAngle(worldUp, yaw)
    .multiplyScalar(distance)
    .add(focus);
  cam.up.set(...up).applyAxisAngle(worldUp, yaw);
  cam.lookAt(focus);
  cam.rotateZ(roll);
  cam.aspect = aspect;
  // Framing is width-limited in a tall phone viewport; keep the loaded sling in view.
  const fit = Math.max(1, 0.9 / aspect);
  cam.fov = (360 / Math.PI) * Math.atan(Math.tan((source.fov * Math.PI) / 360) * fit);
  cam.far = source.far;
  cam.updateProjectionMatrix();
}

interface TunnelView {
  pitch: number;
  yaw: number;
  ar: boolean;
  inline: boolean;
}

const degreesPerRadian = 180 / Math.PI;

/** Fixed virtual eye position; the rear camera's direction and roll drive only the view. */
export function frameLockedDigCamera(
  camera: PerspectiveCamera,
  rear: RearView,
  cameraYaw: number,
  shotYaw: number,
  look: Vector3,
): void {
  const heading = -cameraYaw * degreesPerRadian;
  camera.position.set(0, 1.62, 2.4).applyAxisAngle(worldUp, shotYaw);
  manualLookDirection(camera.up, heading + rear.up.heading, rear.up.elevation);
  manualLookDirection(look, heading + rear.forward.heading, rear.forward.elevation);
  camera.lookAt(look.add(camera.position));
  camera.fov = camera.aspect < 1 ? 67 : 48;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function rearChanged(previous: RearView | undefined, next: RearView | undefined): boolean {
  if (!previous || !next) return previous !== next;
  return (
    Math.abs(previous.forward.heading - next.forward.heading) > 0.1 ||
    Math.abs(previous.forward.elevation - next.forward.elevation) > 0.1 ||
    Math.abs(previous.up.heading - next.up.heading) > 0.1 ||
    Math.abs(previous.up.elevation - next.up.elevation) > 0.1
  );
}

function setLabel(
  canvas: HTMLCanvasElement,
  angle: number,
  swap: boolean,
  tunnel?: TunnelView,
): void {
  const a = launchViewLabel(angle);
  const b = tunnel
    ? `${Math.round(-tunnel.pitch).toString()}° down`
    : launchViewLabel(Math.PI / 2 - angle);
  const primary = swap ? b : a;
  const inset = swap ? a : b;
  if (canvas.dataset.launchPrimary !== primary) canvas.dataset.launchPrimary = primary;
  if (canvas.dataset.launchInset !== inset) canvas.dataset.launchInset = inset;
  const label = canvas.parentElement?.querySelector("[data-inset-label]");
  if (label && label.textContent !== inset) label.textContent = inset;
}

function angularDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** The readout grows with the window instead of staying a thumbnail on large desktops. */
function cornerViewport(w: number, h: number, showingGuide: boolean) {
  const compact = showingGuide ? 232 : 168;
  // Phones are narrow, so the readout takes a larger share of the width there.
  const share = w < 700 ? 0.46 : 0.26;
  const width = Math.min(w * (w < 700 ? 0.5 : 0.32), Math.max(compact, Math.min(560, w * share)));
  const height = width / 1.5;
  return { x: w - width - w * 0.02, y: h - height - h * 0.03, width, height };
}

/** The corner pedestal view is one fixed shot: how far back, and how wide, in scene units. */
const sideDistance = 5.4;
const sideFov = 36;
const insetRadius = 12;
const insetBorder = 2;
/** Composites the corner render with a rounded-rectangle mask and a border. */
function createInsetFrame(floatColor: boolean) {
  const uniforms = {
    map: { value: null as Texture | null },
    size: { value: new Vector2(1, 1) },
    radius: { value: insetRadius },
    border: { value: insetBorder },
    borderColor: { value: new Color("#fff1c8") },
  };
  const material = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader:
      "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D map; uniform vec2 size; uniform float radius; uniform float border;
      uniform vec3 borderColor; varying vec2 vUv;
      void main() {
        vec2 q = abs((vUv - 0.5) * size) - size * 0.5 + radius;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
        float inside = 1.0 - smoothstep(-0.5, 0.5, d);
        float edge = smoothstep(-border - 0.5, -border + 0.5, d);
        gl_FragColor = vec4(mix(texture2D(map, vUv).rgb, borderColor, edge), inside);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new ThreeScene();
  scene.add(quad);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let target: WebGLRenderTarget | undefined;
  return {
    target(width: number, height: number, ratio: number, samples: number): WebGLRenderTarget {
      const w = Math.max(1, Math.round(width * ratio));
      const h = Math.max(1, Math.round(height * ratio));
      if (target?.width !== w || target.height !== h || target.samples !== samples) {
        target?.dispose();
        target = new WebGLRenderTarget(w, h, {
          type: floatColor ? HalfFloatType : UnsignedByteType,
          samples,
        });
      }
      uniforms.size.value.set(w, h);
      uniforms.radius.value = insetRadius * ratio;
      uniforms.border.value = insetBorder * ratio;
      uniforms.map.value = target.texture;
      return target;
    },
    dispose(): void {
      target?.dispose();
      quad.geometry.dispose();
      material.dispose();
    },
    draw(renderer: WebGLRenderer): void {
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      try {
        renderer.render(scene, camera);
      } finally {
        renderer.autoClear = clear;
      }
    },
  };
}

export function createLaunchDualView(
  renderer: WebGLRenderer,
  canvas: HTMLCanvasElement,
  reducedQuality: () => boolean,
) {
  const main = new PerspectiveCamera(32, 1, 0.08, 38);
  const inset = new PerspectiveCamera(32, 1, 0.08, 38);
  const frame = createInsetFrame(renderer.extensions.has("EXT_color_buffer_float"));
  const clearSightline = createAimSightline();
  const look = new Vector3();
  const side = new Vector3();
  const comparisonFocus = new Vector3();
  let elevation = 0;
  let roll = 0;
  let swapped = false;
  let active = false;
  let last: number | undefined;
  let sensorView: RearView | undefined;

  function renderPair(
    scene: Scene,
    primary: PerspectiveCamera,
    focus: Vector3,
    w: number,
    h: number,
    corner: ReturnType<typeof cornerViewport>,
  ): void {
    renderer.setViewport(0, 0, w, h);
    clearSightline(scene, primary.position, focus, () => {
      renderer.render(scene, primary);
    });
    const quality = insetQuality(isCompactCanvas(canvas), reducedQuality());
    const ratio = Math.min(renderer.getPixelRatio(), quality.ratio);
    const target = frame.target(corner.width, corner.height, ratio, quality.samples);
    renderer.setRenderTarget(target);
    try {
      renderer.render(scene, inset);
    } finally {
      renderer.setRenderTarget(null);
    }
    renderer.setScissorTest(true);
    renderer.setScissor(corner.x, corner.y, corner.width, corner.height);
    renderer.setViewport(corner.x, corner.y, corner.width, corner.height);
    try {
      frame.draw(renderer);
    } finally {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, w, h);
    }
    publishBox(w, h, corner);
  }

  /** Publish the corner view's box so overlays and the pull gesture can match it exactly. */
  function publishBox(w: number, h: number, corner: ReturnType<typeof cornerViewport>): void {
    const top = h - corner.y - corner.height;
    const box = [corner.x / w, top / h, corner.width / w, corner.height / h]
      .map((value) => value.toFixed(4))
      .join(",");
    if (canvas.dataset.insetBox === box) return;
    canvas.dataset.insetBox = box;
    const holder = canvas.parentElement;
    if (!holder) return;
    holder.style.setProperty("--inset-w", corner.width.toFixed(1) + "px");
    holder.style.setProperty("--inset-top", top.toFixed(1) + "px");
    holder.style.setProperty("--inset-right", (w - corner.x - corner.width).toFixed(1) + "px");
  }

  function updateView(
    view: LaunchViewing,
    now: number,
    reduced: boolean,
    yaw: number,
    tunnel: TunnelView | undefined,
  ): void {
    const target = view.elevation;
    const dt = last === undefined ? Infinity : Math.min(80, now - last);
    last = now;
    const damping = reduced ? 1 : 1 - Math.exp(-dt / 85);
    elevation += (target - elevation) * damping;
    roll += angularDelta(roll, view.roll) * damping;
    if (Math.abs(target - elevation) < 0.001) elevation = target;
    sensorView = tunnel?.ar ? view.rear : undefined;
    if (sensorView) {
      const key = `${Math.round(-yaw * degreesPerRadian).toString()}/${sensorView.forward.elevation.toFixed(1)}`;
      if (canvas.dataset.arView !== key) canvas.dataset.arView = key;
    } else {
      delete canvas.dataset.arView;
    }
    swapped = sensorView ? false : view.swapped;
    active = true;
  }

  function frameTunnel(focus: Vector3, distance: number, yaw: number, tunnel: TunnelView): void {
    if (sensorView) frameLockedDigCamera(main, sensorView, yaw, tunnel.yaw, look);
    // One view always looks across the actual dig direction, not along the end of the beam.
    const profile = swapped || (tunnel.inline && !sensorView) ? main : inset;
    side.set(1, 0, 0).applyAxisAngle(worldUp, tunnel.yaw);
    const inlineProfile = tunnel.inline && !sensorView;
    comparisonFocus.copy(focus);
    if (inlineProfile) {
      // Give the gopher, sling and both groundward rays room in the recap thumbnail.
      look.set(0, 0, -1).applyAxisAngle(worldUp, tunnel.yaw);
      comparisonFocus.addScaledVector(look, 0.8);
      comparisonFocus.y -= 0.28;
    }
    profile.position
      .copy(comparisonFocus)
      .addScaledVector(side, inlineProfile ? distance * 1.28 : distance);
    profile.position.y += inlineProfile ? 1.5 : 0.5;
    profile.up.copy(worldUp);
    profile.lookAt(comparisonFocus);
    if (inlineProfile) {
      profile.fov *= 1.72;
      profile.updateProjectionMatrix();
    }
  }
  return {
    dispose(): void {
      frame.dispose();
    },
    changed(view: LaunchViewing): boolean {
      return (
        active &&
        (Math.abs(view.elevation - elevation) > 0.001 ||
          Math.abs(angularDelta(roll, view.roll)) > 0.001 ||
          (sensorView === undefined && view.swapped !== swapped) ||
          (sensorView !== undefined && rearChanged(sensorView, view.rear)))
      );
    },
    hide(): void {
      active = false;
      last = undefined;
      delete canvas.dataset.arView;
      sensorView = undefined;
      delete canvas.dataset.launchPrimary;
      delete canvas.dataset.launchInset;
      delete canvas.dataset.insetBox;
    },
    drawManual(scene: Scene, primary: PerspectiveCamera, focus: Vector3): void {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w < 1 || h < 1) return;
      const corner = cornerViewport(w, h, true);
      primary.getWorldDirection(look);
      orthogonalSideDirection(side, look);
      inset.position.copy(focus).addScaledVector(side, sideDistance);
      inset.up.set(0, 1, 0);
      inset.lookAt(focus);
      inset.aspect = corner.width / corner.height;
      inset.fov = sideFov;
      inset.far = primary.far;
      inset.updateProjectionMatrix();
      active = false;
      last = undefined;
      delete canvas.dataset.launchPrimary;
      canvas.dataset.launchInset = "Side";
      renderPair(scene, primary, focus, w, h, corner);
    },
    draw(
      scene: Scene,
      source: PerspectiveCamera,
      focus: Vector3,
      view: LaunchViewing,
      now: number,
      reduced: boolean,
      showingGuide = false,
      yaw = 0,
      tunnel?: TunnelView,
    ): PerspectiveCamera | undefined {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w < 1 || h < 1) return;
      updateView(view, now, reduced, yaw, tunnel);
      setLabel(canvas, elevation, swapped, tunnel);

      const corner = cornerViewport(w, h, showingGuide);
      const distance = Math.max(4.1, source.position.distanceTo(focus));
      cameras(main, focus, source, distance * 1.13, elevation, swapped, roll, w / h, yaw);
      cameras(
        inset,
        focus,
        source,
        distance,
        elevation,
        !swapped,
        roll,
        corner.width / corner.height,
        yaw,
      );

      if (tunnel) frameTunnel(focus, distance, yaw, tunnel);
      if (tunnel?.inline) {
        renderer.setViewport(0, 0, w, h);
        clearSightline(scene, main.position, focus, () => {
          renderer.render(scene, main);
        });
      } else {
        renderPair(scene, main, focus, w, h, corner);
      }
      return main;
    },
  };
}
