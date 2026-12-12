/** The official verdict beat of a little gopher courtroom; scoring lives elsewhere. */
import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  OrthographicCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import type { CourtEvidence } from "../roomAppeals";
import type { CueId } from "../audio/cueIds";
import { playCue, warmAudio } from "../audio/gameAudio";
import { apexActing } from "../sponsors/apex/apexActing";
import { courtEndSeconds, courtMotion, courtStrikeSeconds } from "./courtroomMotion";
import { courtReactionSeconds, createCourtClaimant, frameCourtReaction } from "./courtroomReaction";
import { courtroomRobe, courtroomSet, courtroomSpecs, witnessStep } from "./courtroomSet";
import { disposeTurntableArt } from "./disposeTurntableArt";
import { loadReplayGopher, loadStarterGopher, type GopherModel } from "./gopherModel";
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

function courtActors(
  model: GopherModel,
  art: ReturnType<typeof courtroomSet>,
  evidence: CourtEvidence,
) {
  const cookieCase = evidence === "cookie";
  const cookieWeight = Number(cookieCase);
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
    dish.visible = cookieCase && beat.arriving > 0.001;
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
    gestures.right(target.copy(cookie.position), cookieWeight * beat.swipe * 0.87);
    const grip = gavel.localToWorld(target.set(0, 0.245, -0.049));
    gestures.left(grip, beat.hold * (0.45 + 0.53 * beat.lift));
    if (gavelPaw && beat.lift > 0)
      gavel.position.addScaledVector(
        gavelPaw.getWorldPosition(placement).sub(grip),
        beat.lift ** 0.6,
      );
    if (cookieCase && beat.sniff > 0.02) gestures.look(cookie.position, beat.sniff * 0.64);
    else {
      gestures.look(art.docket.position, beat.papers * 0.61);
      const shake = cookieCase ? 0 : Math.sin(seconds * 22) * beat.judgy * 0.62;
      gestures.look(target.set(0.1 + shake, 1.54, 4), beat.judgy * 0.66 + beat.lift * 0.37);
    }
    gestures.mouth(cookieWeight * 0.29 * beat.swipe + 0.15 * beat.judgy);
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

const courtCues = [
  [0.4, "podium_climb", 0.36],
  [2.74, "profile_tab", 0.32],
  [5.63, "podium_thud", 0.34],
  [6.62, "podium_thud", 0.26],
  [10.65, "profile_catch", 0.35],
  [courtStrikeSeconds, "podium_thud", 0.68],
] as const satisfies readonly (readonly [number, CueId, number])[];

function playCourtBeats(previous: number, elapsed: number, cookie: boolean) {
  const crossed = (at: number) => previous < at && elapsed >= at && elapsed - at < 0.45;
  for (const [at, cue, gain] of courtCues)
    if ((cookie || cue !== "profile_catch") && crossed(at)) playCue(cue, { gain });
  if (crossed(15.9)) playCue(cookie ? "jingle_score" : "points_miss", { gain: 0.38 });
}

function frameCourt(
  camera: OrthographicCamera,
  canvas: HTMLCanvasElement,
  elapsed: number,
  canCut: boolean,
) {
  if (canCut && elapsed >= courtReactionSeconds) {
    frameCourtReaction(camera, elapsed);
    if (canvas.dataset.courtroomShot !== "appellant") canvas.dataset.courtroomShot = "appellant";
    return;
  }
  const { sniff, judgy } = courtMotion(elapsed);
  camera.position.set(0.41, 2.44, 7);
  camera.lookAt(0, 1.12, 0.24);
  camera.zoom = 1 + 0.09 * sniff + 0.035 * judgy;
}

interface CourtCast {
  judge: GopherModel;
  appellant?: GopherModel | undefined;
}

function renderCourtroom(
  canvas: HTMLCanvasElement,
  cast: CourtCast,
  verdict: () => void,
  filedAt: number,
  evidence: CourtEvidence,
) {
  const { judge: model, appellant } = cast;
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
  const judge = courtActors(model, art, evidence);
  const cookieCase = evidence === "cookie";
  const fill = new HemisphereLight(0xffe8c2, 0x8396a6, 2.24);
  const key = new DirectionalLight(0xffd6a1, 2.98);
  key.position.set(-2.4, 3.5, 5);
  const rim = new DirectionalLight(0x98cbad, 1.18);
  rim.position.set(2, 2.9, -2.6);
  scene.add(art.root, fill, key, rim, model.root);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const witness = new Group();
  witness.position.set(1.13, 0.46, 1.24);
  witness.rotation.y = -0.49;
  if (appellant) {
    witness.add(appellant.root);
    witnessStep(art.root);
    witness.scale.setScalar(0.84);
    scene.add(witness);
  }
  const claimant = appellant && createCourtClaimant(appellant, witness, evidence);
  warmAudio([...courtCues.map(([, cue]) => cue), cookieCase ? "jingle_score" : "points_miss"]);
  const started = performance.now() - Math.max(0, Date.now() - filedAt);
  let lastBeat = (performance.now() - started) / 1000;
  if (lastBeat < 0.7) lastBeat = 0;
  let frame = 0;
  let struck = false;
  let still = false;

  function draw(now: number): void {
    const motionOff = reduced.matches || document.hidden;
    const elapsed = motionOff ? courtEndSeconds : Math.min(courtEndSeconds, (now - started) / 1000);
    judge.pose(elapsed);
    claimant?.(elapsed);
    if (!motionOff) playCourtBeats(lastBeat, elapsed, cookieCase);
    lastBeat = elapsed;
    frameCourt(camera, canvas, elapsed, Boolean(claimant) && !motionOff);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    if (elapsed >= courtStrikeSeconds && !struck) {
      struck = true;
      canvas.dataset.courtroomVerdict = cookieCase ? "granted" : "denied";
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
  draw(performance.now());
  canvas.dataset.courtroomScene = "ready";
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", verdict);
    judge.dispose();
    disposeTurntableArt(art.root);
    scene.remove(model.root, witness);
    releaseRenderer(renderer, canvas);
  };
}

/** The canvas is optional presentation; a rig failure cannot block the verdict. */
export default function CourtroomScene({
  onVerdict,
  filedAt,
  appellantCostume,
  evidence = "cookie",
}: {
  onVerdict: () => void;
  filedAt: number;
  appellantCostume?: string | undefined;
  evidence?: CourtEvidence;
}) {
  const currentVerdict = useRef(onVerdict);
  const canvas = useRef<HTMLCanvasElement>(null);
  currentVerdict.current = onVerdict;
  useEffect(() => {
    let closed = false;
    let announced = false;
    let cast: CourtCast | undefined;
    let dispose: (() => void) | undefined;
    function verdict(): void {
      if (closed || announced) return;
      announced = true;
      currentVerdict.current();
    }
    const assetDeadline = window.setTimeout(verdict, 3200);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) verdict();
    const models = [
      loadReplayGopher("classic"),
      appellantCostume
        ? loadStarterGopher(appellantCostume).catch(() => loadStarterGopher("classic"))
        : Promise.resolve(undefined),
    ] as const;
    void Promise.allSettled(models)
      .then(([judge, appellant]) => {
        const guest = appellant.status === "fulfilled" ? appellant.value : undefined;
        if (judge.status === "rejected") {
          guest?.dispose();
          throw judge.reason;
        }
        if (closed || !canvas.current) {
          judge.value.dispose();
          guest?.dispose();
          return;
        }
        window.clearTimeout(assetDeadline);
        cast = { judge: judge.value, appellant: guest };
        dispose = renderCourtroom(canvas.current, cast, verdict, filedAt, evidence);
        if (guest) canvas.current.dataset.courtroomAppellant = appellantCostume;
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
      cast?.judge.dispose();
      cast?.appellant?.dispose();
    };
  }, [appellantCostume, evidence, filedAt]);
  return (
    <canvas
      ref={canvas}
      className="appeal-courtroom"
      aria-hidden="true"
      style={{ display: "block", width: "100%", height: "auto", aspectRatio: "1.87" }}
    />
  );
}
