/** Responsive award stage using the same rigged wardrobe models as the game. */
import { focusPodiumRaid, mountRobinHood } from "./podiumRobinHood";
import type { RobinHoodRaid } from "../robinHoodRaid";
import { allowOptionalGag } from "../sponsors/gagBudget";
import { podiumAudio } from "../audio/podiumAudio";
import { mountPodiumPillows, pillowTakeover } from "../sponsors/podium/podiumPillowFight";
import { releaseRenderer } from "./releaseRenderer";
import { useEffect, useRef, useState } from "react";
import { ACESFilmicToneMapping, OrthographicCamera, Scene, WebGLRenderer } from "three";
import { stageArt } from "./podiumStageArt";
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
  robinHood?: RobinHoodRaid | undefined;
  pillowFight?: boolean | undefined;
  silent?: boolean | undefined;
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
type CastActor = Awaited<ReturnType<typeof castActor>>;

function paintActor({ actor, model }: CastActor, index: number, elapsed: number, reduced: boolean) {
  const pose = podiumFrame(actor, elapsed, reduced);
  model.root.visible = pose.visible;
  if (!pose.visible) return;
  model.root.position.set(pose.x, pose.y, pose.z);
  model.root.rotation.set(pose.pitch, pose.yaw, pose.roll, "YXZ");
  const blink = reduced ? undefined : turntableBlink(index, elapsed);
  model.pose(pose.clip, pose.pose, undefined, blink);
  if (pose.sulk > 0) model.expressSulk(pose.sulk);
}

function podiumElapsed(passed: number, moves: boolean, reduced: boolean, total: number) {
  return reduced ? total : Math.min(total, passed + (moves ? 0 : podiumSeconds));
}

function podiumPhase(canvas: HTMLCanvasElement, elapsed: number, total: number) {
  canvas.dataset.podiumPhase = elapsed >= podiumSeconds ? "settled" : "moving";
  if (total === podiumSeconds) return;
  const raidTime = elapsed - podiumSeconds;
  canvas.dataset.podiumRaid = elapsed >= total ? "finished" : raidTime >= 0 ? "playing" : "waiting";
  canvas.dataset.podiumRaidBeat =
    raidTime >= 5.04
      ? "getaway"
      : raidTime >= 2.85
        ? "handoff"
        : raidTime >= 1.25
          ? "steal"
          : "sneak";
}

function mountPodium(
  canvas: HTMLCanvasElement,
  before: Props["before"],
  after: Props["after"],
  report: (ready: boolean) => void,
  settled: () => void,
  pillowFight: boolean,
  silent: boolean,
  robinHood: RobinHoodRaid | undefined,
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
  const beat = pillowFight && !robinHood ? pillowTakeover(actors) : undefined;
  const pillow =
    beat &&
    mountPodiumPillows(
      scene,
      beat,
      (actor) => cast.find((entry) => entry.actor === actor)?.model.root,
    );
  let raid: ReturnType<typeof mountRobinHood>;
  let guestWait: number | undefined;
  let notified = false;
  let frame = 0;
  let start: number | undefined;
  let loaded = false;
  let visible = false;
  delete canvas.dataset.podiumRaid;
  delete canvas.dataset.podiumRaidBeat;
  canvas.dataset.podiumBump = String(actors.some(({ bumped }) => bumped));
  canvas.dataset.podiumPillowFight = String(pillow !== undefined && !motion.matches);
  function paint(): void {
    if (document.hidden || (loaded && !visible)) return;
    pillow?.restore();
    cast.forEach((entry, index) => {
      paintActor(entry, index, elapsed, motion.matches);
    });
    pillow?.paint(elapsed, motion.matches);
    if (raid) {
      const beatSeconds = elapsed - podiumSeconds;
      focusPodiumRaid(camera, beatSeconds);
      raid.paint(beatSeconds, motion.matches, visible && !silent);
    }
    renderer.render(scene, camera);
  }
  function tick(now: number): void {
    start ??= now;
    const total = podiumSeconds + (raid?.duration ?? 0);
    const elapsedMs = (now - start) / 1000;
    elapsed = podiumElapsed(elapsedMs, moves, motion.matches, total);
    audio(elapsed, !silent && visible && !motion.matches);
    paint();
    podiumPhase(canvas, elapsed, total);
    if (!notified && elapsed >= podiumSeconds) {
      notified = true;
      settled();
    }
    if (elapsed < total) frame = requestAnimationFrame(tick);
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
  const robin =
    robinHood && allowOptionalGag(motion.matches)
      ? loadReplayGopher("classic").catch((error: unknown) => {
          console.debug("Robin Hood costume unavailable", error);
          return undefined;
        })
      : undefined;
  // Standings never wait indefinitely for the optional guest costume or delay the ordinary timer.
  function guestForStage() {
    if (!robin) return undefined;
    return new Promise<Awaited<typeof robin>>((resolve) => {
      let expired = false;
      guestWait = window.setTimeout(() => {
        expired = true;
        resolve(undefined);
      }, 1100);
      void robin.then((guest) => {
        window.clearTimeout(guestWait);
        if (expired || disposed) {
          guest?.dispose();
          resolve(undefined);
        } else resolve(guest);
      });
    });
  }
  function addCast(results: PromiseSettledResult<CastActor>[]) {
    for (const result of results) {
      if (result.status !== "fulfilled") continue;
      if (disposed) result.value.model.dispose();
      else cast.push(result.value);
    }
  }
  function addRaid(guest: Awaited<typeof robin>) {
    if (!guest) return;
    if (robinHood)
      raid = mountRobinHood(
        scene,
        robinHood,
        actors,
        (target) => cast.find(({ actor }) => actor === target)?.model,
        guest,
      );
    if (!raid) guest.dispose();
  }
  void Promise.allSettled(actors.map((actor) => castActor(actor, isCompactCanvas(canvas))))
    .then(async (results) => {
      const guest = await guestForStage();
      addCast(results);
      if (disposed || cast.length !== actors.length) {
        guest?.dispose();
        if (!disposed) unavailable();
        return;
      }
      cast.forEach(({ model }) => {
        scene.add(model.root);
      });
      addRaid(guest);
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
    raid?.dispose();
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
  robinHood,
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
        robinHood,
      );
    } catch {
      complete.current?.();
      return;
    }
  }, [before, after, pillowFight, silent, robinHood]);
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
