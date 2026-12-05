/** Standalone asset inspector. Camera and release stay on the loaded scene until a picker changes. */
import { costumes } from "../src/gopher/costumes";
import { launchScenes, launchScene as launchSceneId } from "../src/gopher/launchScenes";
import { launcherId, launcherIds } from "../src/gopher/launcherMotion";
import { mountStage, type StageInput } from "../src/gopher/gopherStage";
import type { GopherModel } from "../src/gopher/gopherModel";
import type { LaunchPresentation } from "../src/gopher/launchPresentation";
import type { StageAsset } from "../src/gopher/stageAssets";
import { mountRig } from "./rigPreview";
import { Vector3 } from "three";
import { enableSlingDrag } from "./slingDrag";
import { connectViewerCamera, type CameraActions } from "./viewerCamera";

const clips = [
  ["Airplane", 1.417],
  ["BarrelRoll", 2.417],
  ["Cannonball", 1.417],
  ["Cheer", 1.833],
  ["Crash", 1.292],
  ["Dig", 1.917],
  ["DigUnderground", 1.792],
  ["Dive", 1.417],
  ["Idle", 2.417],
  ["Land", 1.208],
  ["PopOut", 1.208],
  ["PullBack", 1.333],
  ["Sniff", 1.125],
  ["SupermanBoth", 1.417],
  ["SupermanOne", 1.417],
  ["Tumble", 2.208],
  ["Wave", 2],
  ["Wingsuit", 1.417],
  ["Blink", 1.125],
] as const;
const labels = {
  grass: "Grass",
  toothpick: "Toothpick",
  sapling: "Sapling",
  neighborhood: "Twig",
  region: "Oak",
  country: "Titanium",
  continent: "Rocket",
  orbital: "Orbital",
  planet: "Planet Buster",
};

function node<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error("Missing viewer element: " + selector);
  return element;
}

const view = node("#view", HTMLDivElement);
const status = node("#status", HTMLSpanElement);
const opening = node("#open-local", HTMLDivElement);
const folder = node("#asset-folder", HTMLInputElement);
const mode = node("#mode", HTMLSelectElement);
const scene = node("#setting", HTMLSelectElement);
const launcher = node("#launcher", HTMLSelectElement);
const costume = node("#costume", HTMLSelectElement);
const clip = node("#clip", HTMLSelectElement);
const elevation = node("#elevation", HTMLInputElement);
const power = node("#power", HTMLInputElement);
const scrub = node("#scrub", HTMLInputElement);
const speed = node("#speed", HTMLInputElement);
const replay = node("#replay", HTMLButtonElement);
const play = node("#play", HTMLButtonElement);
const aim = node("#aim", HTMLButtonElement);
const progress = node("#launch-progress", HTMLProgressElement);
const follow = node("#follow-flight", HTMLInputElement);
const noTravel = new Vector3();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const query = new URLSearchParams(location.search);
const local = location.protocol === "file:";
let cleanup: (() => void) | undefined;
let cameraActions: CameraActions | undefined;
let shot: LaunchPresentation | undefined;
let paused = reduced.matches;
let frame = 0;
let asset: StageAsset | undefined = local
  ? undefined
  : (path) => new URL((document.body.dataset.assetBase ?? "./") + path, location.href).href;

function options(
  select: HTMLSelectElement,
  choices: ReadonlyArray<readonly [string, string]>,
  value: string,
) {
  select.replaceChildren(
    ...choices.map(([id, label]) => new Option(label, id, false, id === value)),
  );
}

options(
  scene,
  launchScenes.map(({ id, label }) => [id, label]),
  launchSceneId(query.get("scene")),
);
options(
  launcher,
  launcherIds.map((id) => [id, labels[id]]),
  launcherId(query.get("launcher") ?? "planet"),
);
options(
  costume,
  costumes.map(({ id, label }) => [id, label]),
  query.get("costume") ?? "classic",
);
options(
  clip,
  clips.map(([name]) => [name, name.replace(/([a-z])([A-Z])/g, "$1 $2")]),
  query.get("clip") ?? "Idle",
);
mode.value = query.get("mode") === "rig" ? "rig" : "stage";
elevation.value = query.get("elevation") ?? elevation.value;
power.value = query.get("power") ?? power.value;

function sync(saveUrl = true): void {
  const rig = mode.value === "rig";
  node("#stage-tools", HTMLDivElement).hidden = rig;
  node("#rig-tools", HTMLDivElement).hidden = !rig;
  scene.disabled = launcher.disabled = rig;
  node("#power-label", HTMLOutputElement).value = power.value + "%";
  node("#elevation-label", HTMLOutputElement).value = elevation.value + "°";
  replay.disabled = view.dataset.ready !== "ready";
  replay.textContent = shot ? "Replay from start" : "Preview launch";
  aim.disabled = replay.disabled || !shot;
  play.textContent = paused ? "Play" : "Pause";
  progress.hidden = rig || !shot;
  if (local || !saveUrl) return;
  const url = new URL(location.href);
  for (const [key, value] of Object.entries({
    mode: mode.value,
    scene: scene.value,
    launcher: launcher.value,
    costume: costume.value,
    clip: clip.value,
    elevation: elevation.value,
    power: power.value,
  }))
    url.searchParams.set(key, value);
  history.replaceState(null, "", url);
}

function setStatus(state: "ready" | "loading" | "unavailable" | "choose"): void {
  view.dataset.ready = state;
  status.hidden = state === "ready";
  const messages = {
    ready: "",
    loading: "Loading 3D assets…",
    choose: "Select apps/web/public to load the local 3D assets.",
    unavailable: local
      ? "Couldn’t load the 3D preview. Check WebGL and that the selected assets are hydrated with Git LFS."
      : "Couldn’t load the 3D preview. Check WebGL and run git lfs pull in the repository.",
  };
  status.textContent = messages[state];
  sync();
}

function stageInput(): StageInput {
  return {
    launcher: launcher.value,
    scenery: launchSceneId(scene.value),
    costume: costume.value,
    power: Number(power.value) / 100,
    elevation: Number(elevation.value),
    holding: Number(power.value) > 0,
    presentation: shot,
    reducedMotion: shot === undefined && reduced.matches,
  };
}

function rigPose(model: GopherModel, dt: number): void {
  const name = clip.value;
  const duration = clips.find(([id]) => id === name)?.[1] ?? 1;
  if (!paused) frame = (frame + (dt * Number(speed.value)) / duration) % 1;
  model.pose(
    name === "Blink" ? "Idle" : name,
    frame,
    undefined,
    name === "Blink" ? frame : undefined,
  );
  scrub.value = String(Math.round(frame * 1000));
}

function receiveCamera(actions: CameraActions): void {
  cameraActions = actions;
}

function cameraCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.setAttribute(
    "aria-label",
    mode.value === "rig"
      ? "Interactive 3D rig preview. Arrow keys pan."
      : "Interactive 3D launch preview. Drag the gopher or pouch to pull and release to fire. Arrow keys pan.",
  );
  canvas.tabIndex = 0;
  view.replaceChildren(canvas, status);
  return canvas;
}

function mount(): void {
  cleanup?.();
  cleanup = undefined;
  cameraActions = undefined;
  shot = undefined;
  if (!asset) {
    setStatus("choose");
    return;
  }
  setStatus("loading");
  const canvas = cameraCanvas();
  try {
    cleanup =
      mode.value === "rig"
        ? mountRig(canvas, costume.value, asset, rigPose, setStatus, receiveCamera)
        : mountStage(canvas, stageInput(), stageInput, setStatus, {
            asset,
            connect: (camera, canvas, targets) => {
              const orbit = connectViewerCamera(camera, canvas, false, receiveCamera);
              let previousPower = power.value;
              const clear = enableSlingDrag(camera, canvas, {
                targets: () => {
                  if (view.dataset.ready !== "ready" || (shot && progress.value < 1)) return;
                  const target = targets();
                  return {
                    pouch: target.pouch,
                    rider: shot ? undefined : target.rider,
                  };
                },
                begin: () => {
                  previousPower = power.value;
                  power.value = "0";
                  shot = undefined;
                  sync(false);
                },
                draw: (percent) => {
                  power.value = String(percent);
                  sync(false);
                },
                finish: (fire) => {
                  if (fire) startReplay();
                  else {
                    power.value = previousPower;
                    sync();
                  }
                },
              });
              return {
                update: (travel) => {
                  orbit.follow(follow.checked ? travel : noTravel);
                  orbit.update();
                },
                dispose: () => {
                  clear();
                  orbit.dispose();
                },
              };
            },
            progress: (ratio) => {
              progress.value = ratio;
            },
          });
  } catch (error) {
    console.warn("3D viewer unavailable", error);
    setStatus("unavailable");
  }
}

const objectUrls = new Map<string, string>();
function readLocalAssets(): void {
  cleanup?.();
  cleanup = undefined;
  for (const url of objectUrls.values()) URL.revokeObjectURL(url);
  objectUrls.clear();
  for (const file of folder.files ?? []) {
    const path = file.webkitRelativePath.split("/").slice(-2).join("/");
    if (/^(gopher\/.+\.glb|launch-scenes\/.+\.webp)$/.test(path))
      objectUrls.set(path, URL.createObjectURL(file));
  }
  asset = objectUrls.has("gopher/classic.glb")
    ? (path) => objectUrls.get(path) ?? "about:blank"
    : undefined;
  mount();
}

function startReplay(): void {
  if (view.dataset.ready !== "ready") return;
  const opts = stageInput();
  shot = {
    launcher: opts.launcher,
    power: opts.power,
    elevation: opts.elevation,
    mode: opts.elevation < 0 ? "tunnel" : "flight",
  };
  progress.value = 0;
  sync();
}

for (const select of [mode, scene, launcher, costume]) select.addEventListener("change", mount);
function endReplay(): void {
  shot = undefined;
  sync();
}
for (const slider of [power, elevation]) slider.addEventListener("input", endReplay);
clip.addEventListener("change", () => {
  frame = 0;
  sync();
});
scrub.addEventListener("input", () => {
  frame = Number(scrub.value) / 1000;
  paused = true;
  sync();
});
play.addEventListener("click", () => {
  paused = !paused;
  sync();
});
replay.addEventListener("click", startReplay);
aim.addEventListener("click", endReplay);
node("#reset", HTMLButtonElement).addEventListener("click", () => cameraActions?.reset());
node("#zoom-in", HTMLButtonElement).addEventListener("click", () => cameraActions?.zoom(0.8));
node("#zoom-out", HTMLButtonElement).addEventListener("click", () => cameraActions?.zoom(1.25));
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-angle]")) {
  button.addEventListener("click", () => {
    elevation.value = button.dataset.angle ?? "0";
    endReplay();
  });
}
opening.hidden = !local;
folder.addEventListener("change", readLocalAssets);
mount();
