/** A real rig runs the vending counter, counting each cone as it hits the floor. */
import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  DirectionalLight,
  Group,
  HemisphereLight,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { playCue } from "../audio/gameAudio";
import { contactShadow } from "../gopher/dioramaFloor";
import { disposeTurntableArt } from "../gopher/disposeTurntableArt";
import { loadReplayGopher, type GopherModel } from "../gopher/gopherModel";
import { releaseRenderer } from "../gopher/releaseRenderer";
import { apexActing } from "../sponsors/apex/apexActing";
import { freePointsProps } from "./freePointsProps";
import { attendantFrame, coneDepartures, coneFrame, freePointsEnd } from "./freePointsMotion";

const positions = [1.42, 0.98, 0.54] as const;

function animateAttendant(model: GopherModel, art: ReturnType<typeof freePointsProps>) {
  const acting = apexActing(model.root);
  const hold = new Vector3();
  const target = new Vector3();
  const point = new Vector3();
  return (seconds: number): void => {
    const { reach, crank, cheer, counting } = attendantFrame(seconds);
    const turn = Math.sin(crank);
    model.root.position.set(-1.37 + 0.12 * reach, 0.02 + 0.145 * cheer ** 3, 0.26);
    model.root.rotation.set(
      0.09 * reach,
      0.1 + 0.59 * reach - 0.47 * cheer,
      -0.13 * reach - 0.19 * cheer,
    );
    model.root.scale.setScalar(1.16);
    if (cheer > 0.02)
      model.pose("Cheer", 0.19 + 0.35 * cheer, {
        clip: "Idle",
        progress: 0.16,
        weight: 1 - cheer * 0.89,
      });
    else model.pose("Idle", 0.16, undefined, counting * 0.28);
    art.machine.rotation.z = 0.031 * turn * reach;
    art.crank.rotation.z = crank;
    art.lamp.emissiveIntensity = 0.27 + 1.4 * reach + 0.69 * cheer;
    art.handle.getWorldPosition(hold);
    acting.left(hold, reach);
    acting.right(point.set(-1.58, 0.71 + counting * 0.27, 0.62), counting * 0.9);
    acting.left(point.set(-0.97, 0.82 + 0.38 * cheer, 0.71), cheer * 0.78);
    if (reach > 0.07) acting.look(hold, 0.5 * reach);
    else {
      acting.look(target.set(0.52 + 0.21 * counting, 0.28, 0.9), counting * 0.64);
      acting.look(target.set(0.07, 1.08, 5), cheer);
    }
    acting.mouth(0.15 * counting + 0.27 * cheer);
  };
}

function makeCamera(canvas: HTMLCanvasElement, renderer: WebGLRenderer) {
  const camera = new OrthographicCamera(-2, 2, 1, -1, 0.1, 25);
  camera.position.set(0.07, 1.88, 6);
  camera.lookAt(0, 0.73, 0);
  function fit(): void {
    const height = Math.max(1, canvas.clientHeight);
    const width = Math.max(1, canvas.clientWidth);
    const halfW = 1.93;
    const halfH = (halfW * height) / width;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.3));
    renderer.setSize(width, height, false);
  }
  return { camera, fit };
}

function mountCounter(canvas: HTMLCanvasElement, model: GopherModel, complete: () => void) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  const scene = new Scene();
  const art = freePointsProps();
  const shadows = new Group();
  const shadowLocations = [-1.38, -0.55, ...positions].map((x) => {
    const anchor = new Group();
    anchor.position.set(x, 0, 0.39);
    anchor.scale.set(0.37, 1, 0.54);
    shadows.add(anchor);
    contactShadow(anchor);
    return anchor;
  });
  const key = new DirectionalLight(0xffe0a5, 2.9);
  key.position.set(-2, 3.6, 5);
  const fill = new HemisphereLight(0xf4f6db, 0x688377, 2.1);
  scene.add(art.root, shadows, key, fill, model.root);
  const move = animateAttendant(model, art);
  const { camera, fit } = makeCamera(canvas, renderer);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const start = performance.now();
  const heard = new Set<number>();
  let frameId = 0;
  let finished = false;

  function moveCones(t: number): number {
    return art.items.reduce((count, cone, index) => {
      const frame = coneFrame(t, coneDepartures[index] ?? 0, positions[index] ?? 0);
      cone.visible = frame.visible;
      cone.position.set(frame.x, frame.y, frame.z);
      cone.rotation.z = frame.rotation;
      if (frame.landed && !heard.has(index)) {
        heard.add(index);
        if (!motion.matches) playCue("podium_thud", { gain: 0.16 + index * 0.034 });
      }
      const shadow = shadowLocations[index + 2];
      if (shadow) shadow.visible = frame.landed;
      return count + (frame.landed ? 1 : 0);
    }, 0);
  }

  function draw(now: number): void {
    const t = motion.matches ? freePointsEnd : Math.min(freePointsEnd, (now - start) / 1000);
    move(t);
    canvas.dataset.pointsCones = String(moveCones(t));
    renderer.render(scene, camera);
    if (t < freePointsEnd) frameId = requestAnimationFrame(draw);
    else if (!finished) {
      finished = true;
      complete();
    }
  }
  const resize = new ResizeObserver(() => {
    fit();
    if (finished) draw(performance.now());
  });
  resize.observe(canvas);
  fit();
  draw(start);
  canvas.dataset.pointsScene = "ready";
  return () => {
    cancelAnimationFrame(frameId);
    resize.disconnect();
    disposeTurntableArt(shadows);
    disposeTurntableArt(art.root);
    scene.remove(model.root);
    releaseRenderer(renderer, canvas);
  };
}

/** Load the existing compact game character after a click, never on the static Shotbook. */
export default function FreePointsScene({ complete }: { complete: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    let gopher: GopherModel | undefined;
    void loadReplayGopher("classic")
      .then((model) => {
        const target = canvas.current;
        if (cancelled || !target) {
          model.dispose();
          return;
        }
        gopher = model;
        cleanup = mountCounter(target, model, complete);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (canvas.current) canvas.current.hidden = true;
        console.debug("Points attendant not available", error);
        complete();
      });
    return () => {
      cancelled = true;
      cleanup?.();
      gopher?.dispose();
    };
  }, [complete]);
  return <canvas ref={canvas} className="free-points-scene" aria-hidden="true" />;
}
