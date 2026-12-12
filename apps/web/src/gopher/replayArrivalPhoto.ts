/** Render the closest licensed photograph at the end of a scored replay, independent of physics. */
import { combinedAbort } from "../combinedAbort";
import {
  Mesh,
  Material,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  type Vector3,
} from "three";
import type { GeoPoint } from "@gopher/engine";
import { arrivalAsset } from "../googleArrival";
import { panoramaApi, photoPoint, type ScenePhoto } from "../mapillaryPhotos";
import { photoNorthU, rotationForNorthU } from "../panoramaNorth";
import { fade } from "./cinematicFlight";
import type { StageInput } from "./gopherStage";
import { panoramaBitmap } from "./panoramaBitmap";
import { landingPhotoSurface } from "./landingPhotoSurface";
import type { LandingPhotoFrame } from "./landingPhotoFrame";
import {
  nearbyLandingRadius,
  wildLandingBackdrop,
  type WildLandingBackdrop,
} from "./wildLandingBackdrop";
import type { WildTerrain } from "./wildLandingTerrain";

interface RealPhotoCredit {
  kind: "photo";
  photo: ScenePhoto;
  distance: number;
  reportUrl?: string;
}
type TerrainCredit = { kind: "terrain"; backdrop: WildLandingBackdrop };
export type ReplayPhotoCredit = RealPhotoCredit | TerrainCredit;

const districtName = "authored arrival scenery";
export { districtName };

function prepareSurface(
  image: ImageBitmap,
  credit: ReplayPhotoCredit,
  northU: number,
  height?: number,
) {
  const texture = new Texture(image);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  const surface = landingPhotoSurface(texture, rotationForNorthU(northU), height);
  return {
    surface,
    credit,
    dispose(): void {
      surface.dispose();
      texture.dispose();
      image.close();
    },
  };
}

async function checkedImage(input: Blob | HTMLCanvasElement, signal: AbortSignal) {
  const image = await panoramaBitmap(input);
  if (signal.aborted || image.width < 900 || Math.abs(image.width / image.height - 2) > 0.035) {
    image.close();
    return undefined;
  }
  return image;
}

async function loadPhoto(point: GeoPoint, radius: number, signal: AbortSignal) {
  const loaded = await arrivalAsset(photoPoint(point), radius, signal);
  if (!loaded) return;
  const northU = photoNorthU(loaded.photo);
  if (northU === undefined) return;
  let image: ImageBitmap | undefined;
  const canvas = loaded.canvas;
  try {
    signal.throwIfAborted();
    image = await checkedImage(
      canvas ?? (await (await panoramaApi()).photoBytes(loaded.photo, signal)),
      signal,
    );
  } finally {
    if (canvas) canvas.width = canvas.height = 0;
  }
  if (!image) return;
  return prepareSurface(
    image,
    {
      kind: "photo",
      photo: loaded.photo,
      distance: loaded.distance,
      ...(loaded.reportUrl ? { reportUrl: loaded.reportUrl } : {}),
    },
    northU,
    loaded.photo.captureHeight,
  );
}

async function loadWildScene(terrain: WildTerrain, signal: AbortSignal) {
  const backdrop = wildLandingBackdrop(terrain);
  const response = await fetch(backdrop.href, { signal, priority: "low" });
  if (!response.ok) throw new Error("Terrain panorama unavailable.");
  const image = await checkedImage(await response.blob(), signal);
  return image
    ? prepareSurface(image, { kind: "terrain", backdrop }, backdrop.northU ?? 0.25)
    : undefined;
}

type Prepared = ReturnType<typeof prepareSurface>;

function prepareArrival(
  point: GeoPoint | undefined,
  radius: number,
  terrain: WildTerrain | undefined,
) {
  const lifetime = new AbortController();
  const signal = combinedAbort(lifetime.signal, AbortSignal.timeout(8500));
  const photoDeadline = new AbortController();
  let exact: Prepared | undefined;
  let fallback: Prepared | undefined;
  let lookingForPhoto = Boolean(point && terrain !== "ocean");

  function keep(value: Prepared | undefined, kind: "exact" | "fallback"): void {
    if (!value) return;
    if (lifetime.signal.aborted || (kind === "exact" && photoDeadline.signal.aborted))
      value.dispose();
    else if (kind === "exact") {
      exact = value;
      fallback?.dispose();
      fallback = undefined;
    } else if (exact) value.dispose();
    else fallback = value;
  }

  function quiet(error: unknown): void {
    if (!signal.aborted && !photoDeadline.signal.aborted)
      console.debug("Arrival imagery unavailable.", error);
  }

  if (terrain)
    void loadWildScene(terrain, signal).then((value) => {
      keep(value, "fallback");
    }, quiet);
  if (point && lookingForPhoto)
    void loadPhoto(
      point,
      nearbyLandingRadius(radius, terrain),
      combinedAbort(signal, photoDeadline.signal),
    )
      .then((value) => {
        keep(value, "exact");
      }, quiet)
      .finally(() => {
        lookingForPhoto = false;
      });

  return {
    pick(amount: number): Prepared | undefined {
      if (exact) return exact;
      if (lookingForPhoto && amount < 0.27) return undefined;
      if (fallback) photoDeadline.abort();
      return fallback;
    },
    closePhotoSearch: () => {
      photoDeadline.abort();
    },
    dispose(): void {
      lifetime.abort();
      exact?.dispose();
      fallback?.dispose();
    },
  };
}

/** Use a ready local panorama before the crash; otherwise blend in the terrain match once. */
export function createReplayArrivalPhoto(
  point: GeoPoint | undefined,
  radius = 50,
  terrain?: WildTerrain,
) {
  const candidates = prepareArrival(point, radius, terrain);
  let active: Prepared | undefined;
  const district = sceneryFade();
  function paint(
    scene: Scene,
    camera: PerspectiveCamera,
    frame: LandingPhotoFrame,
    rider: Vector3,
  ): ReplayPhotoCredit | undefined {
    if (frame.amount <= 0) {
      active?.surface.remove();
      district(scene, 0);
      active = undefined;
      return undefined;
    }
    if (!active && frame.mayBegin) active = candidates.pick(frame.amount);
    if (!active && !frame.mayBegin) candidates.closePhotoSearch();
    if (!active) return undefined;
    active.surface.paint(scene, camera, frame.amount, rider, frame.anchor, terrain === "ocean");
    district(scene, frame.amount);
    return active.credit;
  }
  return {
    paint,
    dispose() {
      candidates.dispose();
    },
  };
}

/** Track staged replay changes without rebuilding the launcher or refetching on every frame. */
export function stageArrivalPhoto(initial: StageInput) {
  const prepare = (opts: StageInput) => {
    const shot = opts.reducedMotion ? undefined : opts.presentation;
    return createReplayArrivalPhoto(shot?.arrival, shot?.arrivalRadius, shot?.arrivalTerrain);
  };
  let shot = initial.presentation;
  let current = prepare(initial);
  let painted = false;
  return {
    hasPaintedPanorama: () => painted,
    sync(opts: StageInput): boolean {
      if (shot === opts.presentation) return false;
      current.dispose();
      shot = opts.presentation;
      current = prepare(opts);
      painted = false;
      return true;
    },
    paint(...args: Parameters<typeof current.paint>) {
      const credit = current.paint(...args);
      painted = credit !== undefined;
      return credit;
    },
    dispose(): void {
      current.dispose();
    },
  };
}

function setProceduralOpacity(material: Material, amount: number): void {
  if (!(material instanceof ShaderMaterial)) return;
  const uniform = material.uniforms.arrivalSceneryOpacity;
  if (uniform) uniform.value = amount;
}

function sceneryFade() {
  let previous: Scene | undefined;
  let hiddenByPhoto = false;
  const original = new Map<Material, { opacity: number; transparent: boolean }>();
  return (scene: Scene, amount: number): void => {
    const authored = scene.getObjectByName(districtName);
    if (!authored || (amount === 0 && previous !== scene)) return;
    if (previous !== scene) {
      previous = scene;
      hiddenByPhoto = false;
      original.clear();
      authored.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const materials: unknown[] = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials)
          if (material instanceof Material)
            original.set(material, {
              opacity: material.opacity,
              transparent: material.transparent,
            });
      });
    }
    // Clear the placeholder buildings early so they do not ghost over the photographed street.
    const authoredAmount = 1 - fade(0, 0.3, amount);
    if (authoredAmount === 0) {
      authored.visible = false;
      hiddenByPhoto = true;
    } else if (hiddenByPhoto) {
      authored.visible = true;
      hiddenByPhoto = false;
    }
    for (const [material, prior] of original) {
      material.opacity = prior.opacity * authoredAmount;
      material.transparent = amount > 0 || prior.transparent;
      setProceduralOpacity(material, authoredAmount);
    }
  };
}

/** Publish changes once for both accessibility credits and replay diagnostics. */
export function reportArrivalCredit(canvas: HTMLCanvasElement) {
  let previous: ReplayPhotoCredit | undefined;
  return (
    credit: ReplayPhotoCredit | undefined,
    show?: (next: ReplayPhotoCredit | undefined) => void,
  ): void => {
    if (credit === previous) return;
    previous = credit;
    if (credit?.kind === "photo") canvas.dataset.arrivalPhoto = credit.photo.id;
    else delete canvas.dataset.arrivalPhoto;
    if (credit?.kind === "terrain") canvas.dataset.arrivalTerrain = credit.backdrop.terrain;
    else delete canvas.dataset.arrivalTerrain;
    show?.(credit);
  };
}
