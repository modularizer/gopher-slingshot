/** Connect pack entries to the production wardrobe rig without touching room state. */
import { Bone, PropertyBinding, type Object3D } from "three";
import type { PackEntry, PackMount } from "../../../../packages/asset-packs/format";
import {
  loadPackCostume,
  loadPackProp,
  loadReplayGopher,
  type GopherModel,
} from "../gopher/gopherModel";
import type { LoadedPack } from "./readPack";

const mountBones: Record<Exclude<PackMount, "ground">, string> = {
  head: "Head",
  chest: "Chest",
  "left-paw": "Forearm.L",
  "right-paw": "Forearm.R",
};
function mountOf(root: Object3D, mount: PackMount): Object3D {
  if (mount === "ground") return root;
  const name = mountBones[mount];
  const bone =
    root.getObjectByName(PropertyBinding.sanitizeNodeName(name)) ?? root.getObjectByName(name);
  if (!(bone instanceof Bone)) throw Error("The chosen rig mount is unavailable.");
  return bone;
}

async function withModelUrl<T>(blob: Blob, load: (url: string) => Promise<T>): Promise<T> {
  const url = URL.createObjectURL(blob);
  try {
    return await load(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadEntryModel(
  pack: LoadedPack,
  entry: PackEntry,
  setProp: (control: (visible: boolean) => void) => void,
): Promise<GopherModel> {
  const blob = pack.asset(entry.model);
  if (!("transform" in entry)) return withModelUrl(blob, loadPackCostume);
  const gopher = await loadReplayGopher("classic");
  let prop: Awaited<ReturnType<typeof loadPackProp>> | undefined;
  try {
    const attach = mountOf(gopher.root, entry.transform.mount);
    prop = await withModelUrl(blob, loadPackProp);
    const { position, rotation, scale } = entry.transform;
    prop.scene.position.set(...position);
    prop.scene.rotation.set(...rotation);
    prop.scene.scale.setScalar(scale);
    attach.add(prop.scene);
    prop.scene.visible = entry.kind === "gear";
    const actor = prop.scene;
    setProp((visible) => {
      actor.visible = visible;
    });
  } catch (error) {
    prop?.dispose();
    gopher.dispose();
    throw error;
  }
  return {
    ...gopher,
    dispose() {
      prop.dispose();
      gopher.dispose();
    },
  };
}
