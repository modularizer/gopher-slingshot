/** Breaks duplicates of the production launcher geometry, never the aiming stage. */
import { Group, Mesh, Plane, Vector3, type Material } from "three";
import { createLauncher } from "./launcherArt";
import { disposeTurntableArt } from "./disposeTurntableArt";

interface Clipping {
  local: Plane;
  world: Plane;
}

const pivotY = 0.82;

function joinPlanes(planes: Plane[]): Clipping[] {
  return planes.map((local) => ({ local, world: local.clone() }));
}

function copyPiece(frame: Group, clip: Clipping[]) {
  const piece = frame.clone(true);
  const materials = new Set<Material>();
  function clipOne(material: Material) {
    const local = material.clone();
    local.clippingPlanes = clip.map(({ world }) => world);
    local.clipShadows = true;
    materials.add(local);
    return local;
  }
  piece.traverse((node) => {
    if (node instanceof Mesh) {
      node.material = Array.isArray(node.material)
        ? (node.material as Material[]).map(clipOne)
        : clipOne(node.material as Material);
      node.frustumCulled = false;
    }
  });
  return { piece, materials };
}

function chunk(source: Group, planes: Plane[], parent: Group) {
  const clip = joinPlanes(planes);
  const { piece, materials } = copyPiece(source, clip);
  const pivot = new Group();
  pivot.position.y = pivotY;
  piece.position.y = -pivotY;
  pivot.add(piece);
  parent.add(pivot);
  return {
    pivot,
    sync() {
      piece.updateWorldMatrix(true, false);
      clip.forEach(({ local, world }) => {
        world.copy(local).applyMatrix4(piece.matrixWorld);
      });
    },
    dispose() {
      materials.forEach((m) => {
        m.dispose();
      });
    },
  };
}

const plane = (x: number, y: number, d: number) => new Plane(new Vector3(x, y, 0), d);

function crashFork(pivot: Group, time: number, side: number): void {
  const air = Math.min(1, time * 1.8);
  const slide = 1 - Math.exp(-time * 2.05);
  const rebound = Math.sin(time * 13) ** 2 * Math.exp(-time * 2.55);
  pivot.rotation.set(0.17 * air, side * 0.37 * air, -side * (1.13 * air - 0.52 * rebound));
  pivot.position.set(
    side * (0.18 * air + 1.09 * slide),
    Math.max(0.38, pivotY + time * 2.4 - time * time * 4.3) + rebound * 0.43,
    side * 0.51 * slide + 0.31 * slide,
  );
}

export function inspectedLauncher(id: string) {
  const rig = createLauncher(id);
  const wreckage = new Group();
  const stump = chunk(rig.root, [plane(0, -1, pivotY)], wreckage);
  const left = chunk(rig.root, [plane(0, 1, -pivotY), plane(-1, 0, 0.004)], wreckage);
  const right = chunk(rig.root, [plane(0, 1, -pivotY), plane(1, 0, 0.004)], wreckage);
  return {
    rig,
    wreckage,
    draw(pull: number, release: number, crash: number, elevation: number) {
      rig.root.visible = crash < 0;
      wreckage.visible = !rig.root.visible;
      rig.update(pull, release, elevation);
      if (crash < 0) return;
      crashFork(left.pivot, crash, -1);
      crashFork(right.pivot, crash, 1);
      stump.sync();
      left.sync();
      right.sync();
    },
    dispose() {
      stump.dispose();
      left.dispose();
      right.dispose();
      disposeTurntableArt(rig.root);
    },
  };
}
