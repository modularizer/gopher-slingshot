/** Responsive award stage using the same rigged wardrobe models as the game. */
import { podiumAudio } from "../audio/podiumAudio";
import { mountPodiumPillows, pillowTakeover } from "../sponsors/podium/podiumPillowFight";
import { releaseRenderer } from "./releaseRenderer";
import { useEffect, useRef, useState } from "react";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";
import { costumes } from "./costumes";
import { loadGopher, loadReplayGopher } from "./gopherModel";
import {
  marks,
  podiumCast,
  podiumFrame,
  podiumSeconds,
  type Actor,
  type PodiumEntrant,
} from "./podiumChoreography";
import { turntableBlink } from "./turntableReactions";
import "./podiumScene.css";
import { fitRenderBuffer, isCompactCanvas } from "./renderBudget";
export type { PodiumEntrant } from "./podiumChoreography";
interface Props {
  before: readonly PodiumEntrant[];
  after: readonly PodiumEntrant[];
  onSettled?: (() => void) | undefined;
  pillowFight?: boolean | undefined;
  silent?: boolean | undefined;
}
const metal = [0xc69238, 0x82a5b6, 0xb97556];
const lit = [0xffe08b, 0xc4edff, 0xffc7a3];
function numberTexture(value: number): CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#13272b";
  ctx.beginPath();
  ctx.roundRect(30, 30, 132, 132, 33);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#fff2c2";
  ctx.stroke();
  ctx.fillStyle = "#fff2c2";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 92px sans-serif";
  ctx.fillText(value.toString(), 96, 102);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
function stageArt(scene: Scene, after: readonly PodiumEntrant[]) {
  const staticArt = new Group();
  scene.add(staticArt);
  const cleanups: (() => void)[] = [];
  function piece(
    geometry: BufferGeometry,
    material: Material,
    x: number,
    y: number,
    z: number,
  ): Mesh {
    const result = new Mesh(geometry, material);
    result.position.set(x, y, z);
    staticArt.add(result);
    cleanups.push(() => {
      geometry.dispose();
      material.dispose();
    });
    return result;
  }
  piece(
    new CylinderGeometry(2.5, 2.57, 0.16, 96),
    new MeshStandardMaterial({ color: 0x25474c, roughness: 0.83 }),
    0,
    0,
    0.21,
  );
  piece(
    new CylinderGeometry(2.54, 2.55, 0.034, 96),
    new MeshBasicMaterial({ color: 0x42777c }),
    0,
    -0.045,
    0.21,
  );
  marks.forEach(([x, y, z], slot) => {
    const winner = after[slot];
    if (!winner) return;
    const shine = lit[slot] ?? 0xffdd96;
    const body = metal[slot] ?? 0x999999;
    piece(
      new BoxGeometry(1.13, y - 0.06, 1.07),
      new MeshStandardMaterial({
        color: body,
        roughness: 0.57,
        metalness: 0.34,
      }),
      x,
      y / 2 + 0.03,
      z,
    );
    piece(
      new BoxGeometry(1.19, 0.1, 1.13),
      new MeshStandardMaterial({
        color: body,
        roughness: 0.46,
        metalness: 0.32,
      }),
      x,
      y - 0.05,
      z,
    );
    piece(
      new BoxGeometry(1.16, 0.024, 1.09),
      new MeshBasicMaterial({ color: shine }),
      x,
      y - 0.105,
      z,
    );
    piece(
      new BoxGeometry(1.15, 0.065, 1.1),
      new MeshStandardMaterial({ color: 0x153034, roughness: 0.61 }),
      x,
      0.105,
      z,
    );
    const badge = numberTexture(winner.place);
    if (badge) {
      piece(
        new PlaneGeometry(0.56, 0.56),
        new MeshBasicMaterial({
          map: badge,
          transparent: true,
          depthWrite: false,
        }),
        x,
        y * 0.52 + 0.035,
        z + 0.546,
      );
      cleanups.push(() => {
        badge.dispose();
      });
    }
    const shadow = piece(
      new CircleGeometry(0.31, 24),
      new MeshBasicMaterial({
        color: 0x19261f,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
      x,
      y + 0.007,
      z,
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.y = 0.65;
  });
  const key = new DirectionalLight(0xffe2b9, 2.25);
  const rim = new DirectionalLight(0x88e6ff, 2.6);
  key.position.set(-3, 6, 5);
  rim.position.set(1.3, 4, -4);
  scene.add(new AmbientLight(0xffefdc, 1.02), key, rim);
  return () => {
    cleanups.forEach((dispose) => {
      dispose();
    });
  };
}
function fit(camera: OrthographicCamera, renderer: WebGLRenderer, canvas: HTMLCanvasElement): void {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const aspect = width / height;
  const vertical = Math.max(2.78, 5.25 / aspect);
  camera.left = (-vertical * aspect) / 2;
  camera.right = (vertical * aspect) / 2;
  camera.top = vertical / 2;
  camera.bottom = -vertical / 2;
  camera.updateProjectionMatrix();
  fitRenderBuffer(renderer, canvas);
}

async function castActor(actor: Actor, compact: boolean) {
  const costume = actor.person.costumeId ?? "classic";
  const load = compact ? loadReplayGopher : loadGopher;
  const model = await load(costume).catch(() => load("classic"));
  model.root.scale.setScalar(1.07);
  return { actor, model };
}
function mountPodium(
  canvas: HTMLCanvasElement,
  before: Props["before"],
  after: Props["after"],
  report: (ready: boolean) => void,
  settled: () => void,
  pillowFight: boolean,
  silent: boolean,
): () => void {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !isCompactCanvas(canvas),
    powerPreference: "low-power",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  const scene = new Scene();
  const camera = new OrthographicCamera(-2.7, 2.7, 1.5, -1.5, 0.1, 30);
  camera.position.set(0.52, 2.8, 8.3);
  camera.lookAt(0, 0.96, 0.16);
  const disposeArt = stageArt(scene, after);
  const actors = podiumCast(before, after);
  const moves = actors.some(({ fromSlot, toSlot }) => fromSlot !== toSlot);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const cast: Awaited<ReturnType<typeof castActor>>[] = [];
  let disposed = false;
  let elapsed = 0;
  const audio = podiumAudio(actors);
  const beat = pillowFight ? pillowTakeover(actors) : undefined;
  const pillow =
    beat &&
    mountPodiumPillows(
      scene,
      beat,
      (actor) => cast.find((entry) => entry.actor === actor)?.model.root,
    );
  let frame = 0;
  let start: number | undefined;
  let loaded = false;
  let visible = false;
  canvas.dataset.podiumBump = String(actors.some(({ bumped }) => bumped));
  canvas.dataset.podiumPillowFight = String(pillow !== undefined && !motion.matches);
  function paint(): void {
    if (document.hidden || (loaded && !visible)) return;
    pillow?.restore();
    for (const [index, { actor, model }] of cast.entries()) {
      const pose = podiumFrame(actor, elapsed, motion.matches);
      model.root.visible = pose.visible;
      if (!pose.visible) continue;
      model.root.position.set(pose.x, pose.y, pose.z);
      model.root.rotation.set(pose.pitch, pose.yaw, pose.roll, "YXZ");
      const blink = motion.matches ? undefined : turntableBlink(index, elapsed);
      model.pose(pose.clip, pose.pose, undefined, blink);
      if (pose.sulk > 0) model.expressSulk(pose.sulk);
    }
    pillow?.paint(elapsed, motion.matches);
    renderer.render(scene, camera);
  }
  function tick(now: number): void {
    start ??= now;
    elapsed =
      motion.matches || !moves ? podiumSeconds : Math.min(podiumSeconds, (now - start) / 1000);
    audio(elapsed, !silent && visible && !motion.matches);
    paint();
    canvas.dataset.podiumPhase = elapsed >= podiumSeconds ? "settled" : "moving";
    if (elapsed < podiumSeconds) frame = requestAnimationFrame(tick);
    else settled();
  }
  function begin(): void {
    if (loaded && visible && start === undefined) tick(performance.now());
  }
  const resize = new ResizeObserver(() => {
    fit(camera, renderer, canvas);
    paint();
  });
  const intersection = new IntersectionObserver(
    ([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible && loaded) paint();
      begin();
    },
    { threshold: 0.24 },
  );
  resize.observe(canvas);
  intersection.observe(canvas);
  const unavailable = (): void => {
    cancelAnimationFrame(frame);
    report(false);
    settled();
  };
  canvas.addEventListener("webglcontextlost", unavailable);
  void Promise.allSettled(actors.map((actor) => castActor(actor, isCompactCanvas(canvas))))
    .then((results) => {
      for (const result of results) {
        if (result.status !== "fulfilled") continue;
        if (disposed) result.value.model.dispose();
        else cast.push(result.value);
      }
      if (disposed) return;
      if (cast.length !== actors.length) {
        unavailable();
        return;
      }
      cast.forEach(({ model }) => {
        scene.add(model.root);
      });
      fit(camera, renderer, canvas);
      loaded = true;
      paint();
      begin();
      report(true);
    })
    .catch(unavailable);
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    resize.disconnect();
    intersection.disconnect();
    canvas.removeEventListener("webglcontextlost", unavailable);
    cast.forEach(({ model }) => {
      model.dispose();
    });
    pillow?.dispose();
    disposeArt();
    releaseRenderer(renderer, canvas);
  };
}
function Portrait({ person }: { person: PodiumEntrant }): React.JSX.Element {
  const index = Math.max(
    0,
    costumes.findIndex(({ id }) => id === person.costumeId),
  );
  return (
    <span
      className="podium-fallback-face"
      style={{
        backgroundImage: `url(${import.meta.env.BASE_URL}characters/room-portraits.webp)`,
        backgroundPosition: `${((index % 5) * 25).toString()}% ${((Math.floor(index / 5) * 100) / 3).toString()}%`,
      }}
    />
  );
}
export default function PodiumScene({
  before,
  after,
  onSettled,
  pillowFight = false,
  silent = false,
}: Props): React.JSX.Element | null {
  const ref = useRef<HTMLCanvasElement>(null);
  const complete = useRef(onSettled);
  complete.current = onSettled;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    setReady(false);
    try {
      return mountPodium(
        ref.current,
        before,
        after,
        setReady,
        () => {
          complete.current?.();
        },
        pillowFight,
        silent,
      );
    } catch {
      complete.current?.();
      return;
    }
  }, [before, after, pillowFight, silent]);
  if (!after.length) return null;
  return (
    <div className="podium-visual" aria-hidden="true" data-podium={ready ? "ready" : "fallback"}>
      {!ready && (
        <div className="podium-fallback">
          {after.slice(0, marks.length).map((person, slot) => (
            <div key={person.id} data-slot={slot}>
              <Portrait person={person} />
              <span>{person.place}</span>
            </div>
          ))}
        </div>
      )}
      <canvas ref={ref} />
    </div>
  );
}
