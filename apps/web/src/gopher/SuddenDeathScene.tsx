/** Film two penalties with the game's real equipped gopher rigs and a compact Three.js set. */
import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  Bone,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { entranceCue, warmAudio } from "../audio/gameAudio";
import type { CueId } from "../audio/cueIds";
import type { ShootoutCast } from "../suddenDeath";
import { apexActing } from "../sponsors/apex/apexActing";
import { loadReplayGopher, type GopherModel } from "./gopherModel";
import { releaseRenderer } from "./releaseRenderer";
import { fitRenderBuffer, isCompactCanvas } from "./renderBudget";
import {
  changeEnds,
  firstBoot,
  fullTime,
  goalBeat,
  penaltyZ,
  saveBeat,
  secondBoot,
  shootoutEnd,
  shootoutMotion,
  smooth,
} from "./suddenDeathMotion";
import { suddenDeathSet } from "./suddenDeathSet";

export type ShootoutBeat = "opening" | "saved" | "return" | "goal" | "finished" | "unavailable";
type Motion = ReturnType<typeof shootoutMotion>;
const asBone = (node: unknown): Bone | undefined => (node instanceof Bone ? node : undefined);

function actor(model: GopherModel) {
  const { root } = model;
  const left = asBone(root.getObjectByName("Leg.L"));
  const right = asBone(root.getObjectByName("Leg.R"));
  const leftRest = left?.quaternion.clone();
  const rightRest = right?.quaternion.clone();
  const acting = apexActing(model.root);
  const target = new Vector3();
  root.scale.setScalar(1.19);
  const clear = () => {
    if (leftRest) left?.quaternion.copy(leftRest);
    if (rightRest) right?.quaternion.copy(rightRest);
  };
  return {
    model,
    shoot(m: Motion, t: number) {
      clear();
      const { kick, second, cheer, sulk } = m;
      const run = Math.sin(Math.PI * kick.run) * (1 - kick.settle);
      const stride = Math.sin(t * 24) * 0.51 * run;
      const reveal = second ? cheer : sulk * 0.64;
      root.position.set(
        -1.1 + 0.78 * kick.run - reveal * 0.02,
        Math.abs(stride) * 0.16 +
          Math.max(0, kick.foot) * 0.047 +
          (second ? Math.sin(cheer * Math.PI) * 0.14 : 0),
        2.78 - 0.95 * kick.run + kick.settle * 0.08,
      );
      root.rotation.set(
        0.14 * run - Math.max(0, kick.foot) * 0.14,
        2.35 + 0.55 * kick.run - 2.33 * reveal,
        -0.11 * kick.foot,
        "YXZ",
      );
      model.pose(
        second && cheer > 0.001 ? "Cheer" : "Idle",
        second && cheer > 0.001 ? cheer * 0.61 : 0.12 + 0.12 * Math.sin(t * 6),
      );
      left?.rotateX(-stride * 0.7);
      right?.rotateX(stride + kick.foot);
      if (sulk) model.expressSulk(sulk * 0.81);
    },
    keep(m: Motion, t: number) {
      clear();
      const { dive, rise, second } = m;
      const fall = dive * (1 - rise);
      const sign = second ? -1 : 1;
      root.position.set(
        -0.1 - sign * 0.74 * dive + (second ? 0.45 : 0.23) * rise,
        0.05 + 0.4 * Math.sin((fall * Math.PI) / 2) + 0.18 * Math.sin(rise * Math.PI),
        -2.29 + 0.35 * dive + 0.23 * (second ? rise : 0),
      );
      root.rotation.set(
        -0.16 * fall,
        0.15 + 0.56 * sign * dive - sign * 0.49 * rise,
        sign * 1.01 * fall,
        "YXZ",
      );
      model.pose("Idle", 0.15 + 0.12 * Math.sin(t * 6 + 0.55));
      if (fall > 0.001) {
        acting.left(target.set(root.position.x - 0.36, 0.69, root.position.z + 0.46), fall * 0.87);
        const reach =
          smooth(saveBeat - 0.21, saveBeat, t) * (1 - smooth(saveBeat, saveBeat + 0.2, t));
        target.set(root.position.x + 0.14, 0.92, root.position.z + 0.61);
        if (!second) target.lerp(new Vector3(-0.69, 0.93, -2.12), reach);
        acting.right(target, fall * 0.91);
      }
      if (second && rise > 0.05) {
        acting.look(target.set(m.ball.x, 0.2, m.ball.z), rise * 0.72);
        model.expressSulk(rise * 0.39);
      }
    },
  };
}

function setCamera(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  t: number,
  aspect: number,
): void {
  const tall = aspect < 1.25;
  // Cut to the reverse kick rather than sliding the actors across the pitch between turns.
  const alternate = Number(t >= changeEnds);
  const pullIn = smooth(6.94, shootoutEnd, t);
  const drift = smooth(0.27, 2.72, t);
  camera.position.set(
    5.9 - 0.7 * drift - 0.71 * alternate + 0.56 * pullIn,
    3.2 + 0.55 * alternate - 0.65 * pullIn,
    5.9 - 0.55 * drift + 0.16 * alternate,
  );
  camera.fov = (tall ? 52 : 47) + Math.max(0, 1.18 - aspect) * 14 - 2.7 * pullIn;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  camera.lookAt(0.21, 0.63 + 0.18 * pullIn, -0.32);
  canvas.dataset.shootoutCamera = pullIn > 0.95 ? "full-time" : "pitch";
}

function stadium(
  canvas: HTMLCanvasElement,
  models: readonly [GopherModel, GopherModel],
  onBeat: (beat: ShootoutBeat) => void,
) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !isCompactCanvas(canvas),
    powerPreference: "low-power",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  const scene = new Scene();
  scene.fog = new Fog(0x536a72, 12, 20);
  const camera = new PerspectiveCamera(46, 1, 0.1, 27);
  const field = suddenDeathSet();
  scene.background = field.sky;
  const [runner, winner] = models.map(actor) as [
    ReturnType<typeof actor>,
    ReturnType<typeof actor>,
  ];
  const sky = new HemisphereLight(0xc9e9f4, 0x7e9668, 2.06);
  const warm = new DirectionalLight(0xffdfa4, 2.66);
  warm.position.set(4, 4.5, 3);
  const rim = new DirectionalLight(0xa7d0fa, 2.11);
  rim.position.set(-5.5, 3.4, -4.8);
  scene.add(field.root, sky, warm, rim, runner.model.root, winner.model.root);

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let t = 0;
  let start: number | undefined;
  let frame = 0;
  let beat: ShootoutBeat | undefined;
  let sounded = 0;
  const sounds: (() => void)[] = [];
  const cues: readonly [number, CueId, number][] = [
    [0.08, "round_start", 0.22],
    [firstBoot, "sling_snap", 0.28],
    [saveBeat, "grip", 0.54],
    [secondBoot, "sling_snap", 0.31],
    [goalBeat, "points_near", 0.45],
    [fullTime, "final_winner", 0.28],
  ];
  warmAudio(cues.map(([, cue]) => cue));

  function paint() {
    const m = shootoutMotion(t);
    const shooter = m.second ? winner : runner;
    const keeper = m.second ? runner : winner;
    shooter.shoot(m, t);
    keeper.keep(m, t);
    field.ball.position.set(m.ball.x, m.ball.y, m.ball.z);
    field.ball.rotation.set(m.ball.spin, 0.43 * m.ball.spin, 0.13 * m.ball.spin);
    field.ballShade.position.set(m.ball.x, 0.018, m.ball.z);
    field.ballShade.material.opacity = Math.max(0.16, 0.55 - m.ball.y * 0.24);
    field.frame.flex(m.shake, t - goalBeat);
    for (const [i, gopher] of [runner, winner].entries()) {
      const shadow = i === 0 ? field.playerShade[0] : field.playerShade[1];
      shadow.position.x = gopher.model.root.position.x;
      shadow.position.z = gopher.model.root.position.z;
    }
    setCamera(camera, canvas, t, canvas.clientWidth / Math.max(1, canvas.clientHeight));
    renderer.render(scene, camera);
  }

  function resize() {
    fitRenderBuffer(renderer, canvas);
    paint();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  function currentBeat(t: number): ShootoutBeat {
    if (t >= fullTime) return "finished";
    if (t >= goalBeat) return "goal";
    if (t >= changeEnds) return "return";
    if (t >= saveBeat) return "saved";
    return "opening";
  }
  function playDueCues(enabled: boolean) {
    for (const [index, [when, cue, gain]] of cues.entries()) {
      if (index < sounded) continue;
      if (t < when) break;
      sounded = index + 1;
      if (enabled && t - when < 0.25) sounds.push(entranceCue(cue, gain));
    }
  }
  function draw(now: number) {
    start ??= now;
    const skip = motion.matches || document.hidden;
    t = skip ? shootoutEnd : Math.min(shootoutEnd, (now - start) / 1000);
    const next = currentBeat(t);
    if (next !== beat) {
      beat = next;
      canvas.dataset.shootoutBeat = next;
      onBeat(next);
    }
    playDueCues(!skip);
    paint();
    if (t < shootoutEnd) frame = requestAnimationFrame(draw);
  }
  fitRenderBuffer(renderer, canvas);
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    sounds.forEach((clear) => {
      clear();
    });
    field.dispose();
    releaseRenderer(renderer, canvas);
  };
}

export default function SuddenDeathScene({
  cast,
  onBeat,
}: {
  cast: ShootoutCast;
  onBeat: (beat: ShootoutBeat) => void;
}): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const surface = canvas.current;
    if (!surface) return;
    let ended = false;
    let retire: (() => void) | undefined;
    const models: GopherModel[] = [];
    const load = async (costume: string) => {
      const model = await loadReplayGopher(costume);
      if (ended) model.dispose();
      else models.push(model);
      return model;
    };
    void Promise.all([
      load(cast.runner.costumeId ?? "classic"),
      load(cast.winner.costumeId ?? "classic"),
    ])
      .then(([runner, winner]) => {
        if (!ended) retire = stadium(surface, [runner, winner], onBeat);
      })
      .catch(() => {
        if (!ended) onBeat("unavailable");
      });
    return () => {
      ended = true;
      retire?.();
      models.forEach((model) => {
        model.dispose();
      });
    };
  }, [cast, onBeat]);
  return (
    <canvas
      ref={canvas}
      aria-label="Two gophers taking penalties on a 3D football pitch"
      data-penalty-spot={penaltyZ}
    />
  );
}
