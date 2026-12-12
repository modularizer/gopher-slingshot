/** Lazy 3D punchline; it uses the dressed game rig without touching the live aiming stage. */
import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  DirectionalLight,
  HemisphereLight,
  Group,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { playCue } from "../audio/gameAudio";
import { fade } from "./cinematicFlight";
import { contactShadow } from "./dioramaFloor";
import { disposeTurntableArt } from "./disposeTurntableArt";
import { loadReplayGopher, type GopherModel } from "./gopherModel";
import { releaseRenderer } from "./releaseRenderer";
import { vacationProps } from "./vacationProps";
import { vacationBackdrop } from "./vacationBackdrop";

function animate(model: GopherModel, art: ReturnType<typeof vacationProps>, t: number) {
  const settle = fade(0.94, 1.83, t);
  const chair = fade(0.12, 0.87, t);
  model.pose("Idle", (t * 0.19) % 1, undefined, undefined, settle * 0.93);
  model.root.position.set(0.31 * (1 - settle), 0.075 * settle, 0.32 - 0.22 * settle);
  model.root.rotation.x = -0.51 * settle;
  art.furniture.root.scale.set(1, 0.11 + 0.89 * chair, 0.83 + 0.17 * chair);
  art.furniture.back.rotation.x = -0.41 - (1 - chair) * 1.65;
  const opened = fade(0.85, 1.56, t);
  art.shade.scale.set(0.08 + 0.92 * opened, 1, 0.08 + 0.92 * opened);
  const glasses = fade(1.62, 2.46, t);
  const head = model.root.getObjectByName("Head");
  const here = head?.getWorldPosition(new Vector3()) ?? new Vector3(0, 0.68, 0.11);
  art.shades.visible = glasses > 0;
  art.shades.position.copy(here).add(new Vector3(0, 0.044 + (1 - glasses) * 0.6, 0.184));
  art.shades.rotation.x = model.root.rotation.x;
}

function mountVacation(canvas: HTMLCanvasElement, model: GopherModel): () => void {
  const art = vacationProps();
  const scenery = vacationBackdrop();
  const scene = new Scene();
  scene.background = scenery.sky;
  art.furniture.root.position.y = -0.099;
  const groundShadow = new Group();
  groundShadow.position.set(-0.05, -0.109, 0);
  groundShadow.scale.set(0.84, 1, 0.82);
  art.root.add(groundShadow);
  const disposeShadow = contactShadow(groundShadow);
  scene.add(scenery.root, model.root, art.root, new HemisphereLight(0xfff4d4, 0x85909b, 2.1));
  const key = new DirectionalLight(0xffe1ac, 3.1);
  key.position.set(1.4, 4, 3.3);
  scene.add(key);
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  const camera = new PerspectiveCamera(35, 1, 0.045, 48);
  camera.position.set(1.12, 1.36, 3.47);
  camera.lookAt(-0.1, 0.63, 0);
  const resize = (): void => {
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.25, window.devicePixelRatio));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  };
  resize();
  const started = performance.now();
  let frame = 0;
  let done = false;
  let shades = false;
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  function paint(now: number): void {
    const reduced = media.matches;
    const t = reduced ? 3.8 : Math.min(3.8, (now - started) / 1000);
    animate(model, art, t);
    scenery.time.value = t;
    if (!reduced && t >= 2.46 && !shades) {
      shades = true;
      playCue("trick_twist", { gain: 0.3 });
    }
    renderer.render(scene, camera);
    done = t >= 3.8;
    if (!done && !document.hidden) frame = requestAnimationFrame(paint);
  }
  const observer = new ResizeObserver(() => {
    resize();
    if (done) paint(performance.now());
  });
  observer.observe(canvas);
  paint(started);
  canvas.dataset.vacationScene = "ready";
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    art.root.removeFromParent();
    disposeTurntableArt(art.root);
    disposeTurntableArt(scenery.root);
    scenery.sky.dispose();
    disposeShadow();
    releaseRenderer(renderer, canvas);
  };
}

export default function VacationScene({
  costumeId,
  onSettle,
}: {
  costumeId: string | undefined;
  onSettle: (ready: boolean) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    let dispose: (() => void) | undefined;
    let gopher: GopherModel | undefined;
    void loadReplayGopher(costumeId ?? "classic")
      .then((model) => {
        const target = canvas.current;
        if (cancelled || !target) {
          model.dispose();
          return;
        }
        gopher = model;
        dispose = mountVacation(target, model);
        onSettle(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.debug("Vacation vignette unavailable", error);
        onSettle(true);
      });
    return () => {
      cancelled = true;
      dispose?.();
      gopher?.dispose();
    };
  }, [costumeId, onSettle]);
  return <canvas ref={canvas} aria-hidden="true" />;
}
