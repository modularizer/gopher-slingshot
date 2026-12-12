/** Load the shared production character and bind its chosen costume to the authored motion. */
import {
  AnimationMixer,
  Bone,
  Box3,
  Group,
  LoopOnce,
  Mesh,
  Quaternion,
  type Object3D,
  SkinnedMesh,
  Vector3,
  type AnimationAction,
} from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { priorityWork } from "../supplementalBudget";
import { styleSpecialCharacter } from "./specialCharacterArt";
import { standardCostumes } from "./costumes";
import { headAim } from "./gopherHeadAim";
import { gopherAssetPool } from "./gopherAssetPool";
import { disposeGopherSkeletons, disposeGopherSource } from "./gopherModelResources";
import { gopherSulk } from "./gopherSulk";
import { createSeatSupport } from "./gopherSeatSupport";

import {
  gameStageAsset,
  replayStageAsset,
  starterStageAsset,
  type StageAsset,
} from "./stageAssets";
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const assets = gopherAssetPool(
  (url) => priorityWork(() => loader.loadAsync(url)),
  disposeGopherSource,
  8,
);
function isSkinned(node: Object3D): node is SkinnedMesh {
  return node instanceof SkinnedMesh;
}
function isBone(node: Object3D): node is Bone {
  return node instanceof Bone;
}
function skinPrimitives(root: Object3D): SkinnedMesh[] {
  const result: SkinnedMesh[] = [];
  root.traverse((node) => {
    if (isSkinned(node)) {
      node.frustumCulled = false;
      result.push(node);
    }
  });
  return result;
}
function allBones(root: Object3D): Map<string, Bone> {
  const bones = new Map<string, Bone>();
  root.traverse((node) => {
    if (isBone(node)) bones.set(node.name, node);
  });
  return bones;
}
function overlayMotion(outfit: Object3D, model: Object3D, body: SkinnedMesh[]): () => void {
  const bones = allBones(model);
  const pairs: [Bone, Bone][] = [];
  for (const [name, bone] of allBones(outfit)) {
    const driver = bones.get(name);
    if (driver) pairs.push([bone, driver]);
  }
  if (pairs.length !== bones.size || pairs.length === 0)
    throw new Error("Costume rig does not match the Classic rig");
  const bindings = skinPrimitives(outfit).flatMap((cloth) => {
    const weights = cloth.morphTargetInfluences;
    const names = cloth.morphTargetDictionary;
    if (!weights || !names) return [];
    return Object.entries(names).flatMap(([name, destination]) => {
      const source =
        body.find(
          (mesh) =>
            mesh.name.startsWith("Painted_gopher_coat") &&
            mesh.morphTargetDictionary?.[name] !== undefined,
        ) ?? body.find((mesh) => mesh.morphTargetDictionary?.[name] !== undefined);
      const index = source?.morphTargetDictionary?.[name];
      return index === undefined ? [] : [{ weights, destination, source, index }];
    });
  });
  return () => {
    for (const [bone, driver] of pairs) {
      bone.position.copy(driver.position);
      bone.quaternion.copy(driver.quaternion);
      bone.scale.copy(driver.scale);
    }
    for (const entry of bindings) {
      entry.weights[entry.destination] = entry.source?.morphTargetInfluences?.[entry.index] ?? 0;
    }
  };
}

interface SeatedTransition {
  clip: string;
  progress: number;
  weight: number;
}

export interface GopherModel {
  root: Group;
  pose(
    clip: string,
    progress: number,
    from?: SeatedTransition,
    blink?: number,
    saddle?: number,
  ): void;
  aimHeadAlong(direction: Vector3, weight: number): void;
  expressSulk(weight: number): void;
  /** Resync a costume shell after a render-only post-pose reach. */
  syncAccessoriesPose?: () => void;
  seatLift(center: Vector3, tilt: Quaternion): number;
  dispose(): void;
}

function seatedHindPaws(model: Object3D) {
  const rig = allBones(model);
  const legs = [rig.get("Leg.L"), rig.get("Leg.R")]
    .filter((bone) => bone !== undefined)
    .map((bone) => ({ bone, authored: bone.quaternion.clone() }));
  const axis = new Vector3();
  const parent = new Quaternion();
  const modelRotation = new Quaternion();
  const adjust = new Quaternion();
  let touched = false;
  return {
    restore(): void {
      if (!touched) return;
      legs.forEach(({ bone, authored }) => {
        bone.quaternion.copy(authored);
      });
      touched = false;
    },
    apply(weight: number): void {
      if (weight <= 0) return;
      model.updateWorldMatrix(true, true);
      model.getWorldQuaternion(modelRotation);
      for (const { bone, authored } of legs) {
        if (!bone.parent) continue;
        authored.copy(bone.quaternion);
        bone.parent.getWorldQuaternion(parent).invert();
        axis.set(1, 0, 0).applyQuaternion(modelRotation).applyQuaternion(parent);
        // Rotate the existing paws forward into a sitting pose; ease this away on takeoff.
        bone.quaternion.premultiply(adjust.setFromAxisAngle(axis, -0.42 * weight));
      }
      touched = true;
    },
  };
}
function animationController(
  source: GLTF,
  model: Object3D,
  root: Group,
  sync: () => void,
): GopherModel {
  const mixer = new AnimationMixer(model);
  let measureSeat: ReturnType<typeof createSeatSupport> | undefined;
  const seatPaws = seatedHindPaws(model);
  const sulk = gopherSulk(model);
  const flightHead = headAim(
    root,
    model.getObjectByName("Head"),
    model.getObjectByName("Hips"),
    model.getObjectByName("Neck"),
  );
  let running: AnimationAction[] = [];

  function authoredAction(clip: string): AnimationAction {
    const authored = source.animations.find((item) => item.name === clip);
    if (!authored) throw new Error("Missing gopher animation: " + clip);
    return mixer.clipAction(authored);
  }

  function setFrame(action: AnimationAction, progress: number, weight: number): void {
    if (!running.includes(action)) {
      action.reset().setLoop(LoopOnce, 1).play();
      action.paused = true;
    }
    action.setEffectiveWeight(weight);
    action.time = Math.max(0, Math.min(1, progress)) * action.getClip().duration;
  }

  function outgoing(clip: string, from: SeatedTransition | undefined) {
    return from && from.weight > 0 && from.clip !== clip
      ? { ...from, action: authoredAction(from.clip) }
      : undefined;
  }

  return {
    root,
    pose(clip, progress, from, blink, saddle = 0) {
      sulk.restore();
      seatPaws.restore();
      flightHead.restore();
      const next = authoredAction(clip);
      const prior = outgoing(clip, from);
      // Blink contains only three eyelid/eye morph tracks, disjoint from the body action.
      const eyelids = blink === undefined ? undefined : authoredAction("Blink");
      const active = [next, prior?.action, eyelids].filter((item) => item !== undefined);
      running
        .filter((action) => !active.includes(action))
        .forEach((action) => {
          action.stop();
        });
      if (prior) setFrame(prior.action, prior.progress, prior.weight);
      setFrame(next, progress, 1 - (prior?.weight ?? 0));
      if (eyelids) setFrame(eyelids, blink ?? 0, 1);
      running = active;
      mixer.update(0);
      seatPaws.apply(saddle);
      sync();
    },
    aimHeadAlong(direction, weight) {
      if (weight <= 0) return;
      flightHead.point(direction, weight);
      sync();
    },
    expressSulk(weight) {
      sulk.apply(weight);
      sync();
    },
    syncAccessoriesPose: sync,
    seatLift(center, tilt) {
      measureSeat ??= createSeatSupport(root);
      return measureSeat(center, tilt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    },
  };
}
function gopherAssets(costume: string, asset: StageAsset, keep: boolean, packOverlay?: string) {
  const item = standardCostumes.find((entry) => entry.id === costume);
  const file = item?.src.split("/").at(-1)?.replace(".png", ".glb");
  const body = assets.acquire(asset("gopher/classic.glb"), keep);
  const overlayUrl =
    packOverlay ?? (costume !== "classic" && file ? asset("gopher/" + file) : undefined);
  const overlay = overlayUrl ? assets.acquire(overlayUrl, keep) : undefined;
  return {
    value: Promise.all([body.value, overlay?.value]),
    release(): void {
      body.release();
      overlay?.release();
    },
  };
}

async function warmGopherAssets(costume: string, asset: StageAsset): Promise<void> {
  const selection = gopherAssets(costume, asset, true);
  try {
    await selection.value;
  } finally {
    selection.release();
  }
}

/** Keep the small, shared first-frame rig ready for launch. */
export function warmStarterGopher(costume: string): Promise<void> {
  return warmGopherAssets(costume, starterStageAsset);
}

/** Parse the compact animated replay rig in the lobby, without cloning or rendering it. */
export function warmReplayGopher(costume: string): Promise<void> {
  return warmGopherAssets(costume, replayStageAsset);
}

function createGopher(
  source: GLTF,
  outfit: GLTF | undefined,
  costume: string,
  release: () => void,
): GopherModel {
  const overlay = outfit && { scene: clone(outfit.scene) };
  const model = clone(source.scene);
  const body = skinPrimitives(model);
  const bounds = new Box3().setFromObject(model);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const root = new Group();
  const normalization = new Group();
  normalization.scale.setScalar(0.89 / size.y);
  normalization.position
    .set(-center.x, -bounds.min.y, -center.z)
    .multiplyScalar(normalization.scale.x);
  normalization.add(model);
  root.add(normalization);
  let sync = (): void => undefined;
  if (overlay) {
    normalization.add(overlay.scene);
    sync = overlayMotion(overlay.scene, model, body);
    // Fine guard hairs can protrude through opaque layers; the coat and texture remain.
    model.traverse((node) => {
      if (node instanceof Mesh && node.name.startsWith("Soft_stroke_fur")) node.visible = false;
    });
  }
  const removeStyle = styleSpecialCharacter(model, costume);
  const view = animationController(source, model, root, sync);
  return {
    ...view,
    dispose(): void {
      view.dispose();
      removeStyle();
      disposeGopherSkeletons(root);
      release();
    },
  };
}

/** Mount a rig; the wardrobe requests transient assets that leave memory when removed. */
export async function loadGopher(
  costume: string,
  asset: StageAsset = gameStageAsset,
  transient = false,
): Promise<GopherModel> {
  const selection = gopherAssets(costume, asset, !transient);
  try {
    const [source, outfit] = await selection.value;
    return createGopher(source, outfit, costume, () => {
      selection.release();
    });
  } catch (error) {
    selection.release();
    throw error;
  }
}
/** Preview validated custom art on the same animated rig without adding a multiplayer costume ID. */
export async function loadPackCostume(overlayUrl: string): Promise<GopherModel> {
  const selection = gopherAssets("classic", replayStageAsset, false, overlayUrl);
  try {
    const [source, outfit] = await selection.value;
    return createGopher(source, outfit, "classic", () => {
      selection.release();
    });
  } catch (error) {
    selection.release();
    throw error;
  }
}

export async function loadPackProp(url: string) {
  const source = await loader.loadAsync(url);
  return {
    scene: source.scene,
    dispose: () => {
      source.scene.removeFromParent();
      disposeGopherSource(source);
    },
  };
}

/** Keep cached full costumes when available; don't require a full download for offline play. */
export async function loadStageGopher(
  costume: string,
  viewAsset?: StageAsset,
): Promise<GopherModel> {
  try {
    return await loadGopher(costume, viewAsset);
  } catch (error) {
    if (viewAsset || navigator.onLine) throw error;
    return loadStarterGopher("classic");
  }
}

/** Use authored replay clips on a compact skin; offline caches may only have the idle starter. */
export async function loadReplayGopher(costume: string): Promise<GopherModel> {
  try {
    return await loadGopher(costume, replayStageAsset);
  } catch {
    return loadStarterGopher(costume).catch(() => loadStarterGopher("classic"));
  }
}

/** Seat and blink the light rig; full action clips only exist on the detailed rig. */
export async function loadStarterGopher(costume: string): Promise<GopherModel> {
  const starter = await loadGopher(costume, starterStageAsset);
  return {
    ...starter,
    pose(clip, progress, _from, blink, saddle) {
      starter.pose("Idle", clip === "Idle" ? progress : 0, undefined, blink, saddle);
    },
  };
}
