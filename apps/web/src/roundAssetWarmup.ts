/** Warm only launch assets, in reusable loader caches, without playing or looking up a landing. */
import { gameStageAsset } from "./gopher/stageAssets";
import { compactWardrobeQuery } from "./gopher/turntableMotion";
import { resolveOrigin } from "./launchOrigins";
import { localStagePhoto, photoPoint, stagePhotoBytes } from "./mapillaryPhotos";
import { photoNorthU } from "./panoramaNorth";
import { runWarmPlan, type RoundWarmStep } from "./roundWarmPlan";

async function warmOrigin(origin: string | undefined, signal: AbortSignal): Promise<boolean> {
  if (!origin || signal.aborted) return false;
  const point = resolveOrigin(origin)?.point;
  if (!point) return false;
  const photo = await localStagePhoto(photoPoint(point)).catch(() => null);
  signal.throwIfAborted();
  if (!photo || photoNorthU(photo) === undefined) return false;
  return Boolean(await stagePhotoBytes(photo, signal).catch(() => null));
}

async function warmScene(
  { scene, origin }: RoundWarmStep,
  signal: AbortSignal,
  photos: Map<string, boolean>,
): Promise<void> {
  if (origin) {
    const loaded = photos.get(origin) ?? (await warmOrigin(origin, signal));
    photos.set(origin, loaded);
    if (loaded) return;
  }
  if (!scene || signal.aborted) return;
  // This matches the default WebGL backdrop URL and the same-origin service-worker cache.
  if (warmedScenes.has(scene)) return;
  const response = await fetch(gameStageAsset("launch-scenes/" + scene + "-360.webp"), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6_000)]),
    priority: "low",
  });
  if (response.ok) {
    await response.blob();
    warmedScenes.add(scene);
  }
}

const warmedScenes = new Set<string>();

/** Fetch the current round first; don't decode extra costumes or start later rounds on aim. */
export async function warmRoundAssets(
  steps: readonly RoundWarmStep[],
  signal: AbortSignal,
  primaryCostume?: string,
): Promise<void> {
  if (signal.aborted) return;
  const photos = new Map<string, boolean>();
  let initial = primaryCostume;
  await runWarmPlan(steps, signal, async (step, active) => {
    const outfit = initial;
    initial = undefined;
    await warmScene(step, active, photos);
    if (!outfit || active.aborted) return;
    await Promise.allSettled([
      import("./RoomRound"),
      import("./gopher/GopherScene"),
      warmCostume(outfit, active),
    ]);
  });
}

async function warmCostume(outfit: string, signal: AbortSignal): Promise<void> {
  // The full body is 14 MB. It is never a speculative transfer for a compact device.
  if (matchMedia(compactWardrobeQuery).matches) return;
  const { warmGopherAssets } = await import("./gopher/gopherModel");
  if (!signal.aborted) await warmGopherAssets(outfit);
}
