/** Warm launch assets and the compact flight rig in reusable caches. */
import { priorityWork } from "./supplementalBudget";
import { combinedAbort } from "./combinedAbort";
import { gameStageAsset } from "./gopher/stageAssets";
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
    signal: combinedAbort(signal, AbortSignal.timeout(6_000)),
    priority: "low",
  });
  if (response.ok) {
    await response.blob();
    warmedScenes.add(scene);
  }
}

const warmedScenes = new Set<string>();

/** Fetch the current round first; don't decode extra costumes or start later rounds on aim. */
export function warmRoundAssets(
  steps: readonly RoundWarmStep[],
  signal: AbortSignal,
  primaryCostume?: string,
  warmFilm = false,
): Promise<void> {
  return priorityWork(() => warmRound(steps, signal, primaryCostume, warmFilm));
}

async function warmRound(
  steps: readonly RoundWarmStep[],
  signal: AbortSignal,
  primaryCostume?: string,
  warmFilm = false,
): Promise<void> {
  if (signal.aborted) return;
  const photos = new Map<string, boolean>();
  const preparation =
    primaryCostume &&
    Promise.allSettled([
      import("./RoomRound"),
      import("./gopher/GopherScene"),
      warmCostume(primaryCostume, signal, warmFilm),
    ]);
  await runWarmPlan(steps, signal, (step, active) => warmScene(step, active, photos));
  await preparation;
}

export async function warmCostume(
  outfit: string,
  signal: AbortSignal,
  warmFilm: boolean,
): Promise<void> {
  const { warmReplayGopher, warmStarterGopher } = await import("./gopher/gopherModel");
  if (signal.aborted) return;
  const rider = warmStarterGopher(outfit);
  if (!warmFilm) {
    await rider;
    return;
  }
  const earth = import("./gopher/cinematicEarth").then(({ warmCinematicEarth }) => {
    if (!signal.aborted) return warmCinematicEarth();
    return undefined;
  });
  await Promise.allSettled([rider, earth, warmReplayGopher(outfit), import("./RoomResults")]);
}
