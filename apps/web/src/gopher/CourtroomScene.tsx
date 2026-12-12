/** The official verdict beat of a little gopher courtroom; scoring lives elsewhere. */
import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { playCue } from "../audio/gameAudio";
import { apexActing } from "../sponsors/apex/apexActing";
import { courtEndSeconds, courtMotion, courtStrikeSeconds } from "./courtroomMotion";
import { courtroomRobe, courtroomSet, courtroomSpecs } from "./courtroomSet";
import { disposeTurntableArt } from "./disposeTurntableArt";
import { loadReplayGopher, type GopherModel } from "./gopherModel";
import { releaseRenderer } from "./releaseRenderer";

function movePaperwork(art: ReturnType<typeof courtroomSet>, beat: ReturnType<typeof courtMotion>) {
  const { docket, stamp } = art;
  docket.position.set(
    0.035 - 0.4 * beat.papers,
    1.035 + 0.34 * beat.papers,
    0.62 - 0.29 * beat.papers,
  );
  docket.rotation.set(
    -Math.PI / 2 + 1.44 * beat.papers,
    -0.15 + 0.87 * beat.page,
    0.2 * beat.papers - 0.22 * beat.page,
  );
  stamp.position.set(
    0.64 - 0.32 * beat.stamp,
    0.98 + 0.18 * Math.sin(beat.stamp * Math.PI),
    0.51 + 0.08 * beat.stamp,
  );
  stamp.rotation.z = 0.3 * Math.sin(beat.stamp * Math.PI);
}

function courtActors(model: GopherModel, art: ReturnType<typeof courtroomSet>) {
  const outfit = courtroomRobe();
  const specs = courtroomSpecs();
  const gestures = apexActing(model.root);
  const head = model.root.getObjectByName("Head");
  const gavelPaw = model.root.getObjectByName("Hand.L");
  const target = new Vector3();
  const placement = new Vector3();
  const neutral = new Quaternion();
  const rootSpace = new Quaternion();
  const turn = new Quaternion();
  model.root.add(outfit, specs);
  model.pose("Idle", 0.16);
  if (head) {
    model.root.getWorldQuaternion(rootSpace).invert();
    head.getWorldQuaternion(neutral).premultiply(rootSpace).invert();
  }

  function pose(seconds: number): void {
    const beat = courtMotion(seconds);
    const { cookie, dish, gavel } = art;
    model.root.position.set(
      -0.023 - 0.1 * beat.sniff - 0.055 * beat.papers,
      0.694 - 0.045 * beat.sniff + 0.012 * Math.sin(seconds * 2.4),
      0.02 + 0.13 * beat.sniff,
    );
    model.root.rotation.set(
      0.15 * beat.sniff + 0.08 * beat.papers,
      -0.11 - 0.38 * beat.sniff - 0.29 * beat.papers + 0.22 * beat.hold,
      0.12 * beat.sniff - 0.055 * beat.hold,
    );
    model.pose("Idle", 0.16 + 0.095 * Math.sin(seconds * 2.05), undefined, 0.46 * beat.swipe);
    movePaperwork(art, beat);
    dish.visible = beat.arriving > 0.001;
    dish.position.set(-1.41 + 0.88 * beat.arriving, 0.964, 0.575);
    cookie.position.set(
      dish.position.x + 0.27 * beat.pocket,
      1.05 + 0.41 * Math.sin(beat.pocket * Math.PI * 0.5),
      dish.position.z - 0.46 * beat.pocket,
    );
    cookie.rotation.x = 0.55 + 1.63 * beat.pocket;
    cookie.rotation.z = 0.19 * beat.arriving;
    cookie.scale.setScalar(Math.max(0.001, 1 - beat.pocket ** 2.7));
    cookie.visible = dish.visible && beat.pocket < 1;
    gavel.position.set(0.78 - 0.23 * beat.lift, 1.075 + 0.46 * beat.lift, 0.81 - 0.39 * beat.lift);
    gavel.rotation.set(-1.36 + 1.18 * beat.lift, 0.03 + 0.23 * beat.lift, -2.82 * beat.lift);
    gestures.right(art.docket.localToWorld(target.set(-0.17, -0.12, -0.01)), beat.papers * 0.82);
    gestures.left(art.stamp.localToWorld(target.set(0, 0.105, 0)), beat.stamp * 0.91);
    gestures.right(target.copy(cookie.position), beat.swipe * 0.87);
    const grip = gavel.localToWorld(target.set(0, 0.245, -0.049));
    gestures.left(grip, beat.hold * (0.45 + 0.53 * beat.lift));
    if (gavelPaw && beat.lift > 0)
      gavel.position.addScaledVector(
        gavelPaw.getWorldPosition(placement).sub(grip),
        beat.lift ** 0.6,
      );
    if (beat.sniff > 0.02) gestures.look(cookie.position, beat.sniff * 0.64);
    else {
      gestures.look(art.docket.position, beat.papers * 0.61);
      gestures.look(target.set(0.1, 1.54, 4), beat.judgy * 0.66 + beat.lift * 0.37);
    }
    gestures.mouth(0.29 * beat.swipe + 0.15 * beat.judgy);
    if (head) {
      model.root.worldToLocal(head.getWorldPosition(target));
      model.root.getWorldQuaternion(rootSpace).invert();
      head.getWorldQuaternion(turn).premultiply(rootSpace).multiply(neutral);
      specs.position.copy(target).add(placement.set(0, 0.082, 0.215).applyQuaternion(turn));
      specs.quaternion.copy(turn);
    }
  }

  function dispose(): void {
    outfit.removeFromParent();
    specs.removeFromParent();
    disposeTurntableArt(outfit);
    disposeTurntableArt(specs);
  }
  return { pose, dispose };
}

function renderCourtroom(canvas: HTMLCanvasElement, model: GopherModel, verdict: () => void) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.26;
  const scene = new Scene();
  scene.background = new Color(0x262321);
  const camera = new OrthographicCamera(-2.1, 2.1, 1.15, -1.15, 0.1, 28);
  camera.position.set(0.41, 2.44, 7);
  camera.lookAt(0, 1.12, 0.24);
  const art = courtroomSet();
  const judge = courtActors(model, art);
  const fill = new HemisphereLight(0xffe8c2, 0x8396a6, 2.24);
  const key = new DirectionalLight(0xffd6a1, 2.98);
  key.position.set(-2.4, 3.5, 5);
  const rim = new DirectionalLight(0x98cbad, 1.18);
  rim.position.set(2, 2.9, -2.6);
  scene.add(art.root, fill, key, rim, model.root);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const started = performance.now();
  let frame = 0;
  let struck = false;
  let still = false;

  function draw(now: number): void {
    const motionOff = reduced.matches || document.hidden;
    const elapsed = motionOff ? courtEndSeconds : Math.min(courtEndSeconds, (now - started) / 1000);
    judge.pose(elapsed);
    const { sniff, judgy } = courtMotion(elapsed);
    camera.zoom = 1 + 0.09 * sniff + 0.035 * judgy;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    if (elapsed >= courtStrikeSeconds && !struck) {
      struck = true;
      canvas.dataset.courtroomVerdict = "granted";
      if (!motionOff) playCue("podium_thud", { gain: 0.47 });
      verdict();
    }
    still = elapsed >= courtEndSeconds;
    if (!still) frame = requestAnimationFrame(draw);
  }

  function size(): void {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const short = h / w;
    const width = Math.max(1.54, 0.965 / Math.max(0.3, short));
    camera.left = -width;
    camera.right = width;
    camera.top = width * short;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.35, window.devicePixelRatio));
    renderer.setSize(w, h, false);
    if (still) draw(performance.now());
  }
  const observer = new ResizeObserver(size);
  observer.observe(canvas);
  canvas.addEventListener("webglcontextlost", verdict, { once: true });
  size();
  draw(started);
  canvas.dataset.courtroomScene = "ready";
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", verdict);
    judge.dispose();
    disposeTurntableArt(art.root);
    scene.remove(model.root);
    releaseRenderer(renderer, canvas);
  };
}

/** The canvas is optional presentation; a rig failure cannot block the verdict. */
export default function CourtroomScene({ onVerdict }: { onVerdict: () => void }) {
  const currentVerdict = useRef(onVerdict);
  const canvas = useRef<HTMLCanvasElement>(null);
  currentVerdict.current = onVerdict;
  useEffect(() => {
    let closed = false;
    let announced = false;
    let model: GopherModel | undefined;
    let dispose: (() => void) | undefined;
    function verdict(): void {
      if (closed || announced) return;
      announced = true;
      currentVerdict.current();
    }
    const assetDeadline = window.setTimeout(verdict, 3200);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) verdict();
    void loadReplayGopher("classic")
      .then((loaded) => {
        if (closed || !canvas.current) {
          loaded.dispose();
          return;
        }
        window.clearTimeout(assetDeadline);
        model = loaded;
        dispose = renderCourtroom(canvas.current, loaded, verdict);
      })
      .catch((error: unknown) => {
        if (closed) return;
        window.clearTimeout(assetDeadline);
        console.debug("Courtroom vignette unavailable", error);
        if (canvas.current) canvas.current.style.display = "none";
        verdict();
      });
    return () => {
      closed = true;
      window.clearTimeout(assetDeadline);
      dispose?.();
      model?.dispose();
    };
  }, []);
  return (
    <canvas
      ref={canvas}
      className="appeal-courtroom"
      aria-hidden="true"
      style={{ display: "block", width: "100%", height: "auto", aspectRatio: "1.87" }}
    />
  );
}
