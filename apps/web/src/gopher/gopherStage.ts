/** Real-time aiming and release scenes; never mutates shot physics. */
import { releaseRenderer } from "./releaseRenderer";
import { centerUncommittedDig, type StageInput } from "./stageInput";
export type { StageInput } from "./stageInput";
import { chooseReplayInput, noteJourneyCameos, stageReplayGag } from "./stageReplayGag";
import {
  ACESFilmicToneMapping,
  Group,
  PerspectiveCamera,
  type Scene,
  WebGLRenderer,
  Vector3,
} from "three";
import { createAdvanceClock } from "../advanceClock";
import { createSlingGripProjection } from "./slingGripProjection";
import { createManualAimCamera, frameDefaultCamera } from "./manualAimCamera";
import { createGroundCompass } from "./groundCompass";
import { createLaunchAimArc } from "./launchAimArc";
import { createLaunchDualView } from "./launchDualView";
import type { LaunchViewing } from "./useLaunchView";
import {
  advanceReplay,
  journeyVeil,
  mountJourney,
  presentationSeconds,
  spliceSeconds,
} from "./cinematicDirector";
import { airborneBlend, type LaunchPresentation } from "./launchPresentation";
import { launchCue } from "./launcherMotion";
import { createLauncher } from "./launcherArt";
import { createSeatChoreography } from "./gopherStageSeat";
import type { GopherModel } from "./gopherModel";
import { stageRider } from "./stageRider";
import { stageArrivalPhoto, reportArrivalCredit } from "./replayArrivalPhoto";
import type { StageView } from "./gopherStageView";
export type { StageView } from "./gopherStageView";
import { debris } from "./stageEnvironment";
import { stageScenes } from "./stageScenes";
import { createWorldAlignment } from "./worldAlignment";
import { createRenderPressure, fitRenderBuffer, isCompactCanvas } from "./renderBudget";
import { visibleFrames } from "./visibleFrames";
import { aimIdleDelay } from "./stageIdle";
import { aimContextRecovery } from "./aimContextRecovery";
export const stageInvalidateEvent = "gopher-stage-invalidate";
export function mountStage(
  canvas: HTMLCanvasElement,
  initial: StageInput,
  input: () => StageInput,
  state: (status: "ready" | "unavailable", graphicsLost?: boolean) => void,
  view?: StageView,
): () => void {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !isCompactCanvas(canvas),
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.localClippingEnabled = true;
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const pressure = createRenderPressure();
  const aspect = () => canvas.clientWidth / Math.max(canvas.clientHeight, 1) || 1;
  const camera = new PerspectiveCamera(view ? 37 : 32, aspect(), 0.08, initial.photo ? 90 : 38);
  const dual = createLaunchDualView(renderer, canvas, () => pressure.reduced);
  const positionGrip = createSlingGripProjection(canvas);
  const focus = new Vector3();
  const restSeat = new Vector3();
  const props = new Group();
  const world = createWorldAlignment(props, camera, focus);
  const aimArc = createLaunchAimArc(props, canvas);
  let idealArc: ReturnType<typeof createLaunchAimArc> | undefined;
  const manualCamera = createManualAimCamera(camera, props, canvas);
  const groundCompass = createGroundCompass();
  const scenes = stageScenes(initial, props, view);
  const arrival = stageArrivalPhoto(initial);
  const showArrival = reportArrivalCredit(canvas);
  let hasPainted = false;
  const particles = debris(props);
  const launcher = createLauncher(initial.launcher);
  const cue = launchCue(initial.launcher);
  const follow = new Vector3(),
    seatMotion = createSeatChoreography(launcher);
  props.add(launcher.root);
  let canceled = false,
    elapsed = 0,
    last = -Infinity,
    completed = false,
    viewTime = 0,
    continuous = false;
  let currentShot: LaunchPresentation | undefined;
  const chooseGag = stageReplayGag();
  let journey: ReturnType<typeof mountJourney> | undefined;
  const loop = visibleFrames(canvas, draw, () => {
    last = -Infinity;
  });
  const resize = new ResizeObserver(() => {
    fitRenderBuffer(renderer, canvas, pressure.reduced);
    camera.aspect = aspect();
    camera.updateProjectionMatrix();
    loop.wake();
  });
  resize.observe(canvas);
  function unavailable(permanent = true): void {
    if (permanent) loop.dispose();
    hasPainted = false;
    if (!canceled) state("unavailable", context.lost || renderer.getContext().isContextLost());
  }
  const context = aimContextRecovery(
    canvas,
    !initial.presentation && !view,
    unavailable,
    loop.wake,
  );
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
    particles(tunneling ? time - seatMotion.detach : -1, seatMotion.anchor, pressure.reduced);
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
    canvas.dataset.replayReady = "true";
    noteJourneyCameos(canvas, shot, opts);
    if (film.route) {
      canvas.dataset.replay = film.route.scored ? "scored-flight" : "authored-flight";
      view?.flightRoute?.(film.route);
    }
    return film;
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
    showArrival(
      arrival.paint(frame.scene, camera, frame.arrival, gopher.root.position),
      opts.onArrivalPhoto,
    );
    view?.guide?.(frame.title, frame.opacity, frame.veil);
    focus.copy(gopher.root.position);
    focus.y += 0.38;
    // Keep the authored follow camera instead of drawing this shot twice on phones.
    renderScene(frame.scene, undefined, opts.reducedMotion);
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
    const primary = drawAim(scene, opts, gopher.root.position, manualFocus);
    groundCompass.publishRing(primary, canvas);
    positionGrip(gopher.root, primary, Boolean(shot), Boolean(view));
  }
  function drawAim(
    scene: Scene,
    opts: StageInput,
    rider: Vector3,
    manualFocus: Vector3 | undefined,
  ): PerspectiveCamera {
    const guide = opts.presentation ? undefined : opts.aimArc;
    const locked = opts.cameraHeading !== undefined;
    const cameraBacked = opts.cameraFeed === true;
    const showingGuide = aimArc(guide, rider, locked, 0, cameraBacked);
    if (opts.idealAim && !idealArc) idealArc = createLaunchAimArc(props, canvas, true);
    idealArc?.(opts.idealAim, rider, true, opts.idealAim?.headingOffset, cameraBacked);
    if (!manualFocus)
      return (
        renderScene(
          scene,
          opts.presentation ? undefined : opts.launchViewing,
          opts.reducedMotion,
          showingGuide,
          opts.inlineDigPreview ? props.rotation.y : undefined,
          centerUncommittedDig(opts),
        ) ?? camera
      );
    dual.drawManual(scene, camera, manualFocus);
    return camera;
  }
  function renderScene(
    scene: Scene,
    viewing: LaunchViewing | undefined,
    reduced: boolean,
    showingGuide = false,
    comparisonHeading?: number,
    centerBeam = false,
  ): PerspectiveCamera | undefined {
    if (viewing)
      return dual.draw(
        scene,
        camera,
        focus,
        viewing,
        viewTime,
        reduced,
        showingGuide,
        world.turn(),
        comparisonHeading,
        centerBeam,
      );
    dual.hide();
    renderer.render(scene, camera);
    return camera;
  }
  function replayDuration(shot: LaunchPresentation): number {
    return presentationSeconds(cue, shot, journey?.missedOptionalLanding);
  }
  const reportClock = createAdvanceClock();
  function renderPose(gopher: GopherModel, opts: StageInput): void {
    const shot = opts.presentation;
    const duration = shot ? replayDuration(shot) : launcher.duration;
    const time = opts.reducedMotion ? 0 : elapsed;
    reportClock(time * 1000, duration * 1000, opts.onPlaybackTiming);
    view?.progress(shot ? Math.min(1, time / duration) : 0);
    const splice = shot?.cinematic ? spliceSeconds(cue, shot) : Infinity;
    if (shot && time >= splice) drawJourney(gopher, opts, shot, splice, duration);
    else renderCloseup(gopher, opts, time, splice, duration);
  }
  const frameBudget = initial.presentation || view ? 16 : 32;
  function updateClock(gopher: GopherModel, opts: StageInput, now: number): void {
    if (currentShot !== opts.presentation) {
      if (arrival.sync(opts)) showArrival(undefined, opts.onArrivalPhoto);
      if (journey) {
        journey.dispose();
        journey = undefined;
        props.add(gopher.root);
      }
      delete canvas.dataset.replay;
      delete canvas.dataset.replayReady;
      delete canvas.dataset.cameo;
      delete canvas.dataset.journeyCameo;
      currentShot = opts.presentation;
      elapsed = 0;
    } else if (Number.isFinite(last)) {
      const delta = (now - last) / 1000;
      elapsed = currentShot ? advanceReplay(elapsed, delta, view?.speed?.() ?? 1) : elapsed + delta;
    }
  }
  function draw(now: number): number | undefined {
    if (canceled || context.lost) return;
    const gap = now - last;
    if (gap < frameBudget) return 0;
    const next = input();
    const gopher = rider.current(next.holding);
    if (!gopher) return;
    if (!completed) updateClock(gopher, next, now);
    viewTime = last = now;
    try {
      const opts = chooseReplayInput(chooseGag, next, cue, elapsed, pressure.reduced);
      renderPose(gopher, opts);
      rider.afterPaint(opts.holding || opts.preparing === true);
      const delay = nextFrame(opts, now, continuous ? gap : Infinity);
      continuous = delay === 0;
      return opts.preparing ? undefined : delay;
    } catch (error) {
      console.warn("3D animation unavailable", error);
      unavailable();
      return undefined;
    }
  }
  function completePlayback(opts: StageInput): boolean {
    const shot = opts.presentation;
    const end = !!shot && !orbit && (opts.reducedMotion || elapsed >= replayDuration(shot));
    if (!completed && end) opts.onPlaybackEnd?.();
    return (completed = end);
  }
  function nextFrame(opts: StageInput, now: number, gap: number): number | undefined {
    if (!hasPainted) {
      hasPainted = true;
      state("ready");
    }
    const end = completePlayback(opts);
    if (pressure.sample(performance.now() - now, gap, frameBudget)) {
      fitRenderBuffer(renderer, canvas, pressure.reduced);
      return 0; // Resizing clears the old buffer; paint the new tier on the next frame.
    }
    if (view || viewIsMoving(opts.launchViewing)) return 0;
    if (opts.presentation) return end ? undefined : 0;
    return aimIdleDelay(elapsed, opts.holding, opts.reducedMotion);
  }
  canvas.addEventListener(stageInvalidateEvent, loop.wake);
  function viewIsMoving(viewing: LaunchViewing | undefined): boolean {
    return viewing !== undefined && dual.changed(viewing);
  }
  const orient = (): void => {
    const opts = input();
    if (!opts.preparing && viewIsMoving(opts.launchViewing)) loop.wake();
  };
  window.addEventListener("deviceorientation", orient);
  window.addEventListener("deviceorientationabsolute", orient);
  void scenes.ready.then(loop.wake);
  let grace: ReturnType<typeof setTimeout> | undefined;
  const waitForScenery = new Promise<void>((resolve) => {
    grace = setTimeout(resolve, 350);
  });
  const sceneryGrace = Promise.race([scenes.ready, waitForScenery]);
  const rider = stageRider({
    initial,
    view,
    props,
    canvas,
    scenery: sceneryGrace,
    wake: loop.wake,
    unavailable,
  });
  const orbit = view?.connect(camera, canvas, () => ({
    pouch: launcher.seat,
    rider: rider.current()?.root.position,
  }));
  return () => {
    canceled = true;
    clearTimeout(grace);
    loop.dispose();
    resize.disconnect();
    canvas.removeEventListener(stageInvalidateEvent, loop.wake);
    window.removeEventListener("deviceorientation", orient);
    window.removeEventListener("deviceorientationabsolute", orient);
    dual.dispose();
    context.dispose();
    arrival.dispose();
    journey?.dispose();
    orbit?.dispose();
    rider.dispose();
    groundCompass.dispose();
    scenes.dispose();
    releaseRenderer(renderer, canvas);
  };
}
