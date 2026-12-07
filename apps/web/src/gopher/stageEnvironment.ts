/** Low-poly staging grounds and cutaway for the local launch animation. */
import { combinedAbort } from "../combinedAbort";
import {
  AmbientLight,
  BoxGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Scene,
  type Vector3,
} from "three";
import { dioramaBackdrop, dioramaSkies } from "./dioramaBackdrop";
import { mountPhotoGround, type StagePhotoRequest } from "./photoGround";
import { dioramaMeshes } from "./dioramaMeshes";
import { defaultLaunchScene, type LaunchSceneId } from "./launchScenes";

import { gameStageAsset, type StageAsset } from "./stageAssets";

function strata(root: Group, earth: MeshStandardMaterial): void {
  for (let i = 0; i < 5; i += 1) {
    const section = new Mesh(new BoxGeometry(6.5, 0.34, 0.68), earth.clone());
    section.material.color.offsetHSL(0, i * 0.019, -i * 0.035);
    section.position.set(0, -0.35 - i * 0.34, -2.6);
    root.add(section);
  }
}
function cutawayGround(): Group {
  const root = new Group();
  const soil = new MeshStandardMaterial({ color: 0x78523d, roughness: 0.95 });
  const disk = new Mesh(new BoxGeometry(6.5, 0.22, 6.3), soil);
  disk.position.set(0, -0.14, -3.1);
  root.add(disk);
  const grass = new MeshStandardMaterial({ color: 0x64975a, roughness: 0.94 });
  const earth = new MeshStandardMaterial({ color: 0x654236, roughness: 0.93 });
  const rock = new MeshStandardMaterial({ color: 0x7b7889, roughness: 0.91 });
  for (let i = 0; i < 31; i += 1) {
    const angle = i * 2.39996;
    const radius = 1.7 + (i % 11) * 0.52;
    const patch = new Mesh(
      i % 4 ? new ConeGeometry(0.09, 0.23, 4) : new IcosahedronGeometry(0.2),
      i % 4 ? grass : rock,
    );
    patch.position.set(Math.cos(angle) * radius, 0.05, Math.sin(angle) * radius - 1.1);
    if (patch.position.z < -0.1) root.add(patch);
  }
  strata(root, earth);
  return root;
}
function dressStage(
  scene: Scene,
  tunnel: boolean,
  scenery: LaunchSceneId,
  asset: StageAsset,
): { ready: Promise<void>; dispose: () => void } {
  scene.background = new Color(dioramaSkies[scenery]);
  if (tunnel) {
    scene.background.lerp(new Color(0x271d22), 0.42);
    scene.add(cutawayGround());
  }
  scene.fog = new Fog(scene.background, 5.8, 11);
  const meshes = dioramaMeshes(scenery, tunnel);
  const backdrop = dioramaBackdrop(scene, scenery, tunnel, asset);
  scene.add(meshes.root);
  return {
    ready: backdrop.ready,
    dispose: () => {
      backdrop.dispose();
      meshes.dispose();
    },
  };
}

function photoOrDiorama(
  scene: Scene,
  scenery: LaunchSceneId,
  asset: StageAsset,
  request: StagePhotoRequest,
  eagerFallback: boolean,
) {
  const lifetime = new AbortController();
  const signal = combinedAbort(lifetime.signal, AbortSignal.timeout(6500));
  // The panorama replaces this once it loads, or the diorama does if there is none.
  scene.background = new Color(dioramaSkies[scenery]);
  let early = eagerFallback ? dressStage(scene, false, scenery, asset) : undefined;
  let cleanup: (() => void) | undefined;
  const ready = request
    .load()
    .then(async (photo) => {
      if (!photo || signal.aborted) return false;
      cleanup = await mountPhotoGround(scene, photo, signal);
      if (early) {
        scene.fog = null;
        const foreground = scene.getObjectByName(scenery + " diorama foreground");
        if (foreground) foreground.visible = false;
        early.dispose();
        early = undefined;
      }
      request.show(photo);
      return true;
    })
    .catch(() => false)
    .then(async (applied) => {
      if (applied || lifetime.signal.aborted || early) return;
      const fallback = dressStage(scene, false, scenery, asset);
      cleanup = fallback.dispose;
      await fallback.ready;
    });
  return {
    ready: early ? Promise.race([early.ready, ready]) : ready,
    dispose() {
      lifetime.abort();
      early?.dispose();
      cleanup?.();
    },
  };
}

export function prepareStage(
  scene: Scene,
  tunnel: boolean,
  scenery: LaunchSceneId = defaultLaunchScene,
  asset = gameStageAsset,
  photo?: StagePhotoRequest,
  bare = false,
  eagerFallback = false,
) {
  const dressing = bare
    ? { ready: Promise.resolve(), dispose: () => undefined }
    : photo && !tunnel
      ? photoOrDiorama(scene, scenery, asset, photo, eagerFallback)
      : dressStage(scene, tunnel, scenery, asset);
  scene.add(new HemisphereLight(0xcaf2ff, 0x785b46, 1.95), new AmbientLight(0xffdeb7, 0.43));
  const key = new DirectionalLight(0xffdfad, 2.35);
  key.position.set(-3, 5, 4);
  const rim = new DirectionalLight(0xa1e6ff, 1.6);
  rim.position.set(1, 2, -5);
  scene.add(key, rim);
  return dressing;
}
export function debris(
  scene: Scene | Group,
): (time: number, origin: Vector3, reduced?: boolean) => void {
  const root = new Group();
  scene.add(root);
  root.visible = false;
  const art = new IcosahedronGeometry(0.066, 0);
  const pieces = Array.from({ length: 26 }, (_, i) => {
    const mesh = new Mesh(art, new MeshBasicMaterial({ color: i % 3 ? 0xd1a063 : 0x7b4533 }));
    root.add(mesh);
    return mesh;
  });
  return (time, origin, reduced) => {
    root.visible = time > 0 && time < 1.5;
    if (!root.visible) return;
    root.position.copy(origin);
    pieces.forEach((piece, i) => {
      piece.visible = !reduced || i % 3 === 0;
      if (!piece.visible) return;
      const angle = i * 2.39996;
      const span = time * (0.37 + (i % 7) * 0.2);
      piece.position.set(
        Math.cos(angle) * span,
        Math.max(-0.28, time * (0.6 + (i % 3) * 0.3) - time * time * 0.9),
        Math.sin(angle) * span,
      );
      piece.scale.setScalar(0.35 + (1 - Math.min(1, time)) * (i % 5) * 0.45);
    });
  };
}
