/** Real-time aiming and release scenes; never mutates shot physics. */
import {
  ACESFilmicToneMapping,
  Group,
  PerspectiveCamera,
  type Scene,
  WebGLRenderer,
  Vector3,
} from "three";
import { createManualAimCamera, frameDefaultCamera, type ManualAim } from "./manualAimCamera";
import { createGroundCompass, type CompassReading } from "./groundCompass";
import type { AimTrajectory } from "../aimTrajectory";
import { createLaunchAimArc } from "./launchAimArc";
import { createLaunchDualView } from "./launchDualView";
import type { LaunchViewing } from "./useLaunchView";
import type { CinematicAngle, CinematicRoute } from "./cinematicFlight";
import {
  advanceReplay,
  journeyVeil,
  mountJourney,
  presentationSeconds,
  spliceSeconds,
} from "./cinematicDirector";
import { airborneBlend } from "./launchPresentation";
import { launchCue } from "./launcherMotion";
import { createLauncher } from "./launcherArt";
import type { LaunchPresentation } from "./launchPresentation";
import { createSeatChoreography } from "./gopherStageSeat";
import { loadGopher, type GopherModel } from "./gopherModel";
import type { LaunchSceneId } from "./launchScenes";
import { createReplayArrivalPhoto, type ReplayPhotoCredit } from "./replayArrivalPhoto";
import type { StagePhotoRequest } from "./photoGround";
import type { StageAsset } from "./stageAssets";
import { debris } from "./stageEnvironment";
import { stageScenes } from "./stageScenes";
import { createWorldAlignment } from "./worldAlignment";
export interface StageInput {
  launcher: string;
  costume: string;
  scenery?: LaunchSceneId;
  photo?: StagePhotoRequest | undefined;
  onArrivalPhoto?: ((credit: ReplayPhotoCredit | undefined) => void) | undefined;
  power: number;
  elevation: number;
  holding: boolean;
  presentation: LaunchPresentation | undefined;
  reducedMotion: boolean;
  launchViewing?: LaunchViewing | undefined;
  manualAim?: ManualAim | undefined;
  /** Phone-sensor heading: the pedestal stays put on screen and the world turns around it. */
  worldHeading?: number | undefined;
  /** A live camera feed sits behind the canvas: draw only the launcher and compass over it. */
  cameraFeed?: boolean | undefined;
  /** Build no backdrop, panorama or foreground: a camera feed is the background. */
  bare?: boolean | undefined;
  compass?: CompassReading | undefined;
  aimArc?: AimTrajectory | undefined;
  onPlaybackEnd?: (() => void) | undefined;
}
export interface StageView {
  angle?(): CinematicAngle;
  speed?(): number;
  guide?(title: string, opacity: number, veil: string): void;
  flightRoute?(route: CinematicRoute): void;
  asset: StageAsset;
  progress(ratio: number): void;
  connect(
    camera: PerspectiveCamera,
    canvas: HTMLCanvasElement,
    targets: () => { pouch: Vector3; rider: Vector3 | undefined },
  ): {
    update(travel: Vector3): void;
    dispose(): void;
  };
}
/** How long the first frame waits for scenery before drawing the figure without it. */
const sceneryGraceMs = 350;
export function mountStage(
  canvas: HTMLCanvasElement,
  initial: StageInput,
  input: () => StageInput,
  state: (status: "ready" | "unavailable") => void,
  view?: StageView,
): () => void {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(Math.min(1.55, window.devicePixelRatio));
  const camera = new PerspectiveCamera(view ? 37 : 32, 1, 0.08, initial.photo ? 90 : 38);
  const dual = createLaunchDualView(renderer, canvas);
  const focus = new Vector3();
  const restSeat = new Vector3();
  const props = new Group();
  const world = createWorldAlignment(props, camera, focus);
  const aimArc = createLaunchAimArc(props, canvas);
  const manualCamera = createManualAimCamera(camera, props, canvas);
  const groundCompass = createGroundCompass();
  const scenes = stageScenes(initial, props, view);
  const arrival = createReplayArrivalPhoto(
    initial.reducedMotion ? undefined : initial.presentation?.arrival,
    initial.presentation?.arrivalRadius,
  );
  let lastArrival: ReplayPhotoCredit | undefined;
  const particles = debris(props);
  const launcher = createLauncher(initial.launcher);
  const cue = launchCue(initial.launcher);
  const follow = new Vector3();
  const seatMotion = createSeatChoreography(launcher);
  props.add(launcher.root);
  let gopher: GopherModel | undefined;
  const orbit = view?.connect(camera, canvas, () => ({
    pouch: launcher.seat,
    rider: gopher?.root.position,
  }));
  let canceled = false,
    frame = 0,
    elapsed = 0;
  let visible = true,
    last = -Infinity,
    completed = false,
    viewTime = 0;
  let currentShot: LaunchPresentation | undefined;
  let journey: ReturnType<typeof mountJourney> | undefined;
  let hasPainted = false;
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
  });
  observer.observe(canvas);
  const resize = new ResizeObserver(() => {
    const ratio = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
    renderer.setSize(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight), false);
    camera.aspect = ratio || 1;
    camera.updateProjectionMatrix();
    last = -Infinity;
    completed = false;
  });
  resize.observe(canvas);
  function unavailable(): void {
    if (!canceled) state("unavailable");
  }
  canvas.addEventListener("webglcontextlost", unavailable);
  let paintedShot: LaunchPresentation | undefined;
  function samplePose(
    gopher: GopherModel,
    opts: StageInput,
    tunneling: boolean,
    duration: number,
  ): number {
    const release = opts.presentation;
    if (release && paintedShot === release && elapsed > duration + 0.05) return duration;
    const time = seatMotion(gopher, opts, opts.reducedMotion ? 0 : elapsed);
    particles(tunneling ? time - seatMotion.detach : -1, seatMotion.anchor);
    paintedShot = release;
    return time;
  }
  function positionCloseCamera(
    gopher: GopherModel,
    mode: LaunchPresentation["mode"] | undefined,
    time: number,
  ): void {
    follow.set(0, 0, 0);
    if (mode === "flight" && time > cue.detachSeconds) {
      follow
        .copy(gopher.root.position)
        .sub(seatMotion.anchor)
        .multiplyScalar(airborneBlend(time - cue.detachSeconds));
    }
    if (orbit) orbit.update(follow);
    else
      frameDefaultCamera(
        camera,
        mode !== undefined,
        mode === "tunnel",
        time,
        follow,
        scenes.grounded(),
      );
  }
  function beginJourney(
    gopher: GopherModel,
    opts: StageInput,
    shot: LaunchPresentation,
    splice: number,
  ) {
    seatMotion(gopher, opts, splice);
    positionCloseCamera(gopher, shot.mode, splice);
    const film = mountJourney(
      camera,
      gopher,
      shot,
      cue,
      splice,
      scenes.show(shot.mode === "tunnel"),
      launcher.root,
    );
    if (film.route) {
      canvas.dataset.replay = film.route.scored ? "scored-flight" : "authored-flight";
      view?.flightRoute?.(film.route);
    }
    return film;
  }
  function drawArrival(scene: Scene, amount: number, show: StageInput["onArrivalPhoto"]): void {
    const credit = arrival.paint(scene, camera, amount);
    if (credit !== lastArrival) {
      lastArrival = credit;
      if (credit) canvas.dataset.arrivalPhoto = credit.photo.id;
      else delete canvas.dataset.arrivalPhoto;
      show?.(credit);
    }
  }
  function drawJourney(
    gopher: GopherModel,
    opts: StageInput,
    shot: LaunchPresentation,
    splice: number,
    duration: number,
  ): void {
    journey ??= beginJourney(gopher, opts, shot, splice);
    if (shot.mode === "flight") launcher.update(shot.power, elapsed, shot.elevation);
    const frame = journey.update(Math.min(elapsed, duration) - splice, view?.angle?.() ?? "Auto");
    drawArrival(frame.scene, frame.arrivalMix, opts.onArrivalPhoto);
    view?.guide?.(frame.title, frame.opacity, frame.veil);
    focus.copy(gopher.root.position);
    focus.y += 0.38;
    renderScene(
      frame.scene,
      shot.mode === "tunnel" ? undefined : opts.launchViewing,
      opts.reducedMotion,
    );
  }
  function renderCloseup(
    gopher: GopherModel,
    opts: StageInput,
    time: number,
    splice: number,
    duration: number,
  ): void {
    const shot = opts.presentation;
    const tunnel = shot?.mode === "tunnel";
    const stayPut = opts.manualAim && !shot ? seatMotion.rest(gopher, opts, restSeat) : undefined;
    const sampled = samplePose(gopher, opts, tunnel, duration);
    positionCloseCamera(gopher, shot?.mode, sampled);
    view?.guide?.(
      shot ? "Launch" : "",
      journeyVeil(time - splice, tunnel),
      tunnel ? "#554232" : "#e4e5db",
    );
    focus.copy(follow);
    focus.y += 0.99;
    const scene = scenes.show(tunnel);
    const manualFocus = manualCamera(opts.manualAim, stayPut ?? gopher.root.position);
    const aligned = world.arrange(scene, opts, manualFocus !== undefined);
    groundCompass.update(scene, opts.compass, aligned);
    groundCompass.publishRing(camera, canvas);
    drawAim(scene, opts, gopher.root.position, manualFocus);
  }
  /**
   * Sensor aiming: turn the launcher and the camera together about the pedestal's axis, so the
   * pedestal never rotates on screen and the scenery sweeps around it as the phone turns.
   */
  function drawAim(
    scene: Scene,
    opts: StageInput,
    rider: Vector3,
    manualFocus: Vector3 | undefined,
  ): void {
    const guide = opts.presentation || opts.elevation < 0 ? undefined : opts.aimArc;
    const showingGuide = aimArc(guide, rider);
    if (manualFocus) dual.drawManual(scene, camera, manualFocus);
    else renderScene(scene, opts.launchViewing, opts.reducedMotion, showingGuide);
  }
  function renderScene(
    scene: Scene,
    viewing: LaunchViewing | undefined,
    reduced: boolean,
    showingGuide = false,
  ): void {
    if (viewing)
      dual.draw(scene, camera, focus, viewing, viewTime, reduced, showingGuide, world.turn());
    else {
      dual.hide();
      renderer.render(scene, camera);
    }
  }
  function renderPose(gopher: GopherModel, opts: StageInput): void {
    const shot = opts.presentation;
    const duration = shot ? presentationSeconds(cue, shot) : launcher.duration;
    const time = opts.reducedMotion ? 0 : elapsed;
    view?.progress(shot ? Math.min(1, time / duration) : 0);
    const splice = shot?.cinematic ? spliceSeconds(cue, shot) : Infinity;
    if (shot && time >= splice) drawJourney(gopher, opts, shot, splice, duration);
    else renderCloseup(gopher, opts, time, splice, duration);
  }
  function atEnd(opts: StageInput): boolean {
    const shot = opts.presentation;
    return (
      !orbit &&
      shot !== undefined &&
      (opts.reducedMotion || elapsed >= presentationSeconds(cue, shot))
    );
  }
  const frameBudget = initial.presentation || view ? 16 : 34;
  const waiting = (now: number, viewing: LaunchViewing | undefined): boolean =>
    !visible ||
    now - last < frameBudget ||
    (completed && (viewing === undefined || !dual.changed(viewing)));
  function updateClock(gopher: GopherModel, opts: StageInput, now: number): void {
    if (currentShot !== opts.presentation) {
      if (journey) {
        journey.dispose();
        journey = undefined;
        props.add(gopher.root);
      }
      delete canvas.dataset.replay;
      currentShot = opts.presentation;
      elapsed = 0;
    } else if (Number.isFinite(last)) {
      elapsed = advanceReplay(elapsed, (now - last) / 1000, view?.speed?.() ?? 1);
    }
  }
  function draw(now: number): void {
    if (!gopher || canceled) return;
    frame = requestAnimationFrame(draw);
    const opts = input();
    if (waiting(now, opts.launchViewing)) return;
    if (!completed) updateClock(gopher, opts, now);
    viewTime = now;
    last = now;
    try {
      renderPose(gopher, opts);
      if (!hasPainted) {
        hasPainted = true;
        state("ready");
      }
      if (!completed && atEnd(opts)) opts.onPlaybackEnd?.();
      completed = atEnd(opts);
    } catch (error) {
      console.warn("3D animation unavailable", error);
      cancelAnimationFrame(frame);
      unavailable();
    }
  }
  // The gopher and launcher are the point of the screen: show them as soon as they are ready. A
  // panorama can take seconds to arrive, so scenery only gets a short grace period and then
  // fades in behind the figure when it lands.
  let grace: ReturnType<typeof setTimeout> | undefined;
  const sceneryGrace = Promise.race([
    scenes.ready,
    new Promise<void>((resolve) => {
      grace = setTimeout(resolve, sceneryGraceMs);
    }),
  ]);
  void Promise.all([loadGopher(initial.costume, view?.asset), sceneryGrace])
    .then(([model]) => {
      if (canceled) {
        model.dispose();
        return;
      }
      gopher = model;
      props.add(model.root);
      draw(performance.now());
    })
    .catch((error: unknown) => {
      console.warn("3D scene unavailable", error);
      unavailable();
    });
  return () => {
    canceled = true;
    clearTimeout(grace);
    cancelAnimationFrame(frame);
    resize.disconnect();
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", unavailable);
    arrival.dispose();
    journey?.dispose();
    orbit?.dispose();
    if (gopher) {
      props.remove(gopher.root);
      gopher.dispose();
    }
    groundCompass.dispose();
    scenes.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
