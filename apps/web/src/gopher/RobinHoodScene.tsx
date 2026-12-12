/** A short, nonblocking 3D entrance and coin toss. Points already live in the room log. */
import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  OrthographicCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { playCue } from "../audio/gameAudio";
import { apexActing } from "../sponsors/apex/apexActing";
import { disposeTurntableArt } from "./disposeTurntableArt";
import { loadReplayGopher, type GopherModel } from "./gopherModel";
import { releaseRenderer } from "./releaseRenderer";
import { robinHoodSet } from "./robinHoodSet";

const smooth = (from: number, to: number, t: number) => {
  const a = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return a * a * (3 - 2 * a);
};

function actors(model: GopherModel, art: ReturnType<typeof robinHoodSet>) {
  const head = model.root.getObjectByName("Head");
  const gestures = apexActing(model.root);
  const position = new Vector3();
  const target = new Vector3();
  const quat = new Quaternion();
  const root = new Quaternion();
  const neutral = new Quaternion();
  model.root.add(art.costume, art.hat);
  model.pose("Idle", 0.15);
  if (head) head.getWorldQuaternion(neutral).invert();

  return (t: number, staticFrame: boolean) => {
    const entry = smooth(0, 0.85, t);
    const bend = smooth(0.85, 1.3, t) - smooth(1.5, 1.95, t);
    const toss = smooth(1.6, 2.15, t) - smooth(2.55, 3.15, t);
    model.root.position.set(
      -1.28 + 1.03 * entry,
      -0.075 + Math.abs(Math.sin(entry * Math.PI * 3)) * 0.095,
      0.2,
    );
    model.root.rotation.set(bend * 0.26, 0.31 + bend * 0.48 - toss * 0.31, -0.055 * toss);
    model.pose("Idle", 0.2 + Math.sin(t * 2.7) * 0.1);
    art.purse.position.set(
      0.63 - 0.38 * smooth(1.22, 1.8, t) + 0.51 * toss,
      0.24 + 0.45 * smooth(1.25, 1.83, t) + 0.08 * toss,
      0.48 + 0.18 * toss,
    );
    art.purse.rotation.z = 0.18 - toss * 0.83;
    gestures.left(art.purse.position, bend * 0.63 + toss * 0.83);
    gestures.right(target.set(-0.64, 1.14 + 0.21 * toss, 0.71), toss * 0.85);
    gestures.look(art.purse.position, bend * 0.64);
    gestures.mouth(toss * 0.3);
    if (head) {
      model.root.worldToLocal(head.getWorldPosition(position));
      model.root.getWorldQuaternion(root).invert();
      head.getWorldQuaternion(quat).premultiply(root).multiply(neutral);
      art.hat.position.copy(position).add(target.set(-0.012, 0.175, 0.033).applyQuaternion(quat));
      art.hat.quaternion.copy(quat);
    }
    art.coins.forEach((coin, index) => {
      const start = 1.83 + index * 0.075;
      const u = staticFrame ? 0.35 + index * 0.055 : (t - start) / 1.1;
      const a = Math.max(0, Math.min(1, u));
      const end = (index % 2 ? -1 : 1) * (0.72 + 0.125 * index);
      coin.position.set(
        0.53 + end * a,
        0.76 + Math.sin(Math.PI * a) * (0.43 + index * 0.038) - a * 0.7,
        0.74 + a * 0.33,
      );
      coin.rotation.set(0.25 + t * 4.1 + index, t * 4.7 + index * 2.4, 0.8 * a);
      coin.visible = u > 0 && u < 1;
    });
  };
}

function mount(canvas: HTMLCanvasElement, model: GopherModel) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new Scene();
  scene.background = new Color(0x344c35);
  scene.fog = new Fog(0x344c35, 5, 11);
  const camera = new OrthographicCamera(-2, 2, 1, -1, 0.1, 20);
  camera.position.set(0.15, 1.7, 5.0);
  camera.lookAt(0, 0.68, 0.05);
  camera.zoom = 1.15;
  const sun = new DirectionalLight(0xffd69c, 3.9);
  sun.position.set(-2, 3.5, 4);
  const rim = new DirectionalLight(0xffdd87, 2.05);
  rim.position.set(1.9, 2.7, -2.5);
  const art = robinHoodSet();
  const pose = actors(model, art);
  scene.add(model.root, art.root, new HemisphereLight(0xc8ddb4, 0x415538, 2.09), sun, rim);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = performance.now();
  let frame = 0;
  let sounded = false;
  let settled = false;
  function draw(now: number) {
    const t = reduced ? 2.45 : Math.min(3.7, (now - start) / 1000);
    pose(t, reduced);
    renderer.render(scene, camera);
    if (!reduced && !sounded && t >= 2.1 && !document.hidden) {
      sounded = true;
      playCue("profile_equip", { gain: 0.32 });
    }
    settled = reduced || t >= 3.7;
    if (!settled) frame = requestAnimationFrame(draw);
  }
  function size() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight);
    const width = Math.max(1.65, (0.99 * w) / h);
    camera.left = -width;
    camera.right = width;
    camera.top = (width * h) / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.25, devicePixelRatio));
    renderer.setSize(w, h, false);
    if (settled) draw(performance.now());
  }
  const observer = new ResizeObserver(size);
  observer.observe(canvas);
  size();
  draw(start);
  canvas.dataset.robinHoodScene = "ready";
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    disposeTurntableArt(art.root);
    disposeTurntableArt(art.hat);
    disposeTurntableArt(art.costume);
    art.hat.removeFromParent();
    art.costume.removeFromParent();
    releaseRenderer(renderer, canvas);
  };
}

export default function RobinHoodScene({ onUnavailable }: { onUnavailable: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fallback = useRef(onUnavailable);
  fallback.current = onUnavailable;
  useEffect(() => {
    let closed = false;
    let model: GopherModel | undefined;
    let release: (() => void) | undefined;
    const deadline = window.setTimeout(() => {
      fallback.current();
    }, 4200);
    void loadReplayGopher("classic")
      .then((loaded) => {
        if (closed || !canvas.current) {
          loaded.dispose();
          return;
        }
        model = loaded;
        release = mount(canvas.current, loaded);
        clearTimeout(deadline);
      })
      .catch(() => {
        if (!closed) fallback.current();
      });
    return () => {
      closed = true;
      clearTimeout(deadline);
      release?.();
      model?.dispose();
    };
  }, []);
  return <canvas className="robin-hood-scene" ref={canvas} aria-hidden="true" />;
}
