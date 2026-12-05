/** Decide which launch scenes can be warmed without choosing a round or exposing its target. */
import { featuredOrigins } from "./featuredOrigins";
import { shotOriginId } from "./launchOrigins";
import { eachDestination } from "./locations";
import type { RoomState } from "./room";
import { eachPlan } from "./roomEach";
import { roundScenery } from "./roundAim";
import type { LaunchSceneId } from "./gopher/launchScenes";

export interface RoundWarmStep {
  scene?: LaunchSceneId;
  origin?: string;
}

export function roundWarmPlan(state: RoomState, personal?: string): RoundWarmStep[] {
  if (state.phase === "complete") return [];
  const lobby = state.phase === "lobby";
  const each = lobby && eachDestination(state.modeId) ? eachPlan(state) : undefined;
  const offsets = lobby ? 0 : state.round;
  const steps = Array.from(
    { length: Math.max(0, (each?.originIds.length ?? state.rounds) - offsets) },
    (_, i) => {
      const round = i + offsets;
      const canonical = lobby
        ? (each?.originIds[round] ?? (round === 0 ? state.originId : ""))
        : (state.roundOriginIds?.[round] ?? state.originId);
      const origin = shotOriginId(canonical, personal, state.allowPlayerOrigins === true);
      return { scene: roundScenery(round), ...(origin ? { origin } : {}) };
    },
  );
  // Future random origins are not known yet. Warm the small bundled pool only, not live lookups.
  if (lobby && !each && steps.slice(1).some((step) => !step.origin))
    return [...steps, ...featuredOrigins().map(({ id }) => ({ origin: id }))];
  return steps;
}

export async function runWarmPlan(
  steps: readonly RoundWarmStep[],
  signal: AbortSignal,
  warmOne: (step: RoundWarmStep, signal: AbortSignal) => Promise<void>,
): Promise<void> {
  const seen = new Set<string>();
  for (const step of steps) {
    if (signal.aborted) return;
    const picked: RoundWarmStep = {};
    if (step.scene && !seen.has("scene:" + step.scene)) {
      picked.scene = step.scene;
      seen.add("scene:" + step.scene);
    }
    if (step.origin && !seen.has("origin:" + step.origin)) {
      picked.origin = step.origin;
      seen.add("origin:" + step.origin);
    }
    if (!picked.origin && !picked.scene) continue;
    // A new fallback is only useful if the earlier round's shared photo did not load.
    if (step.origin) picked.origin = step.origin;
    await warmOne(picked, signal).catch((error: unknown) => {
      if (!signal.aborted) console.debug("Round background warmup skipped.", error);
    });
  }
}
