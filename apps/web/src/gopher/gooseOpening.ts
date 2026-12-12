/** Actual live-stage visitor. The pad hits a 3D board and leaves ink beside the launcher. */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from "three";
import { playCue } from "../audio/gameAudio";
import { tabStorage } from "../tabStorage";
import { createInspector } from "./gooseInspectorArt";
import { disposeTurntableArt } from "./disposeTurntableArt";
import { advanceGooseOpening, gooseOpeningMotion, inspectionExitAt } from "./gooseOpeningMotion";
import type { StageInput } from "./stageInput";

function paperTexture(stamped: boolean): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const pen = c.getContext("2d");
  if (!pen) throw new Error("Missing inspection label context");
  pen.fillStyle = "#f3dda6";
  pen.fillRect(0, 0, 512, 256);
  pen.strokeStyle = "#654a31";
  pen.lineWidth = 8;
  pen.strokeRect(11, 12, 490, 232);
  pen.textAlign = "center";
  pen.fillStyle = "#433626";
  pen.font = "bold 27px system-ui";
  pen.fillText("DEPT. OF GOOSE SAFETY", 256, 55);
  pen.strokeStyle = "#8f7955";
  if (!stamped) {
    for (const y of [103, 137, 171, 205]) {
      pen.beginPath();
      pen.moveTo(76, y);
      pen.lineTo(435, y);
      pen.stroke();
    }
  } else {
    pen.translate(256, 142);
    pen.rotate(-0.105);
    pen.strokeStyle = "#a32623";
    pen.lineWidth = 6;
    pen.strokeRect(-222, -33, 444, 69);
    pen.fillStyle = "#a32623";
    pen.font = "950 45px system-ui";
    pen.fillText("QUESTIONABLE", 0, 16);
  }
  const out = new CanvasTexture(c);
  out.colorSpace = SRGBColorSpace;
  out.anisotropy = 4;
  return out;
}

function clipboard() {
  const root = new Group();
  const blank = paperTexture(false);
  const ink = paperTexture(true);
  const oak = new MeshStandardMaterial({ color: 0x8c6138, roughness: 0.75 });
  const metal = new MeshStandardMaterial({ color: 0xa0a7a7, roughness: 0.37, metalness: 0.45 });
  const label = new MeshBasicMaterial({ map: blank, toneMapped: false });
  const plate = new Mesh(new BoxGeometry(0.94, 0.49, 0.043), oak);
  const sheet = new Mesh(new PlaneGeometry(0.887, 0.44), label);
  const clip = new Mesh(new BoxGeometry(0.137, 0.053, 0.03), metal);
  sheet.position.z = 0.024;
  clip.position.set(0, 0.229, 0.03);
  root.add(plate, sheet, clip);
  return {
    root,
    stamp() {
      label.map = ink;
    },
    dispose() {
      blank.dispose();
      ink.dispose();
    },
  };
}

function rubberStamp() {
  const root = new Group();
  const handle = new Mesh(
    new CylinderGeometry(0.038, 0.061, 0.125, 16),
    new MeshStandardMaterial({ color: 0x76543a }),
  );
  const shoe = new Mesh(
    new BoxGeometry(0.166, 0.05, 0.123),
    new MeshStandardMaterial({ color: 0x882932 }),
  );
  handle.position.y = 0.073;
  root.add(handle, shoe);
  return root;
}

function gooseWalk(
  actor: ReturnType<typeof createInspector>,
  beat: ReturnType<typeof gooseOpeningMotion>,
  deck: number,
): void {
  actor.root.visible = !beat.finished;
  const movingOut = beat.exit > 0.001;
  actor.root.position.set(
    2.9 - 1.9 * beat.arrival + 2.53 * beat.exit,
    deck + Math.abs(beat.step) * 0.067,
    0.45 - 0.3 * beat.arrival + 0.34 * beat.exit,
  );
  actor.root.rotation.y =
    -1.12 + beat.wait * 0.55 + (movingOut ? 2.95 : 0) * Math.min(1, beat.exit * 8);
  actor.goose.rotation.z = beat.step * 0.087;
  actor.neck.rotation.x = 0.12 * beat.wait + 0.26 * beat.stamp;
  actor.left.rotation.x = beat.step * 0.62;
  actor.right.rotation.x = -beat.step * 0.62;
  actor.wings[0].rotation.z = beat.stamp * 0.38;
  actor.wings[1].rotation.z = -beat.wait * 0.22;
}

export function createGooseOpening(canvas: HTMLCanvasElement) {
  const root = new Group();
  root.name = "Goose Inspector: pre-launch visit";
  const bird = createInspector();
  const board = clipboard();
  const stamp = rubberStamp();
  const stake = new Mesh(
    new BoxGeometry(0.062, 0.58, 0.069),
    new MeshStandardMaterial({ color: 0x5f4630, roughness: 0.85 }),
  );
  board.root.add(stamp);
  root.add(bird.root, board.root, stake);
  const view = new Vector3();
  let token: string | undefined;
  let lastFrame = 0;
  let shown = false;
  let skip = false;
  let duration = 0;

  function start(key: string, elapsed: number): void {
    token = key;
    shown = tabStorage.getItem("gopher-goose-visit:" + key) === "yes";
    lastFrame = elapsed;
    duration = 0;
    skip = shown;
    if (shown) board.stamp();
  }
  function displayStatus(motion: ReturnType<typeof gooseOpeningMotion>, key: string): void {
    canvas.dataset.gooseVisit = motion.finished
      ? "aim"
      : motion.stamped
        ? "questionable"
        : "inspection";
    if (!motion.stamped || shown) return;
    shown = true;
    board.stamp();
    tabStorage.setItem("gopher-goose-visit:" + key, "yes");
    if (!skip) playCue("podium_thud", { gain: 0.48 });
  }

  function posePaper(
    scene: Scene,
    motion: ReturnType<typeof gooseOpeningMotion>,
    camera: PerspectiveCamera,
  ): void {
    const deck = scene.getObjectByName("Compass dial")?.position.y ?? 0;
    gooseWalk(bird, motion, deck);
    board.root.visible = duration >= 0.48;
    board.root.position.set(
      0.92 + (1 - motion.arrival) * 0.69,
      deck + 0.43 + motion.wait * 0.13,
      0.76 - (1 - motion.arrival) * 0.29,
    );
    camera.getWorldPosition(view);
    board.root.lookAt(view);
    board.root.rotateZ(-0.045 + motion.stamp * 0.07);
    // Stamp travels into the actual face of the clipboard, not through the floor.
    stamp.visible = motion.wait > 0.1;
    stamp.position.set(
      0.29 * (1 - motion.stamp),
      0.24 * (1 - motion.stamp),
      0.27 - 0.22 * motion.stamp,
    );
    stamp.rotation.set(Math.PI / 2 + 0.28 * (1 - motion.stamp), 0.03, -0.16);
    stake.position.set(0.92, deck + 0.27, 0.71);
    stake.visible = duration >= 1.9;
  }

  return {
    draw(
      scene: Scene,
      props: Group,
      opts: StageInput,
      elapsed: number,
      camera: PerspectiveCamera,
    ): void {
      const key = opts.gooseVisit;
      root.visible = opts.sabotage === "goose-inspector" && !opts.presentation && !opts.preparing;
      if (!root.visible || !key) {
        duration = inspectionExitAt;
        return;
      }
      if (token !== key) start(key, elapsed);
      if (root.parent !== props) props.add(root);
      skip ||= opts.reducedMotion || opts.holding;
      duration = skip ? inspectionExitAt : advanceGooseOpening(duration, elapsed - lastFrame);
      lastFrame = elapsed;
      const motion = gooseOpeningMotion(duration);
      posePaper(scene, motion, camera);
      displayStatus(motion, key);
    },
    playing(): boolean {
      return root.visible && duration < inspectionExitAt;
    },
    dispose(): void {
      root.removeFromParent();
      board.dispose();
      bird.shadow();
      disposeTurntableArt(root);
    },
  };
}
