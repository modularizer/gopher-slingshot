/** Choose replay-only effects without changing the scored shot. */
import { exactLocalLaunch } from "./privateLaunchResult";
import { useMemo } from "react";
import type { TolerantResult } from "@gopher/engine";
import type { RoomRoundProps } from "./RoomRound";
import type { SabotageKind } from "./roomSabotage";
import { scoredPresentation } from "./gopher/scoredPresentation";
import { roundScenery } from "./roundAimPlan";
import {
  AIR_CAMEOS,
  broomChaseCameo,
  dinosaurCameo,
  dinosaurLandingAllowed,
  pocketMapCameo,
} from "./sponsors/apex/apexGagTiming";
import { isLightReplayGag } from "./sponsors/gagBudget";
import { hashSeed } from "./seededRandom";
import { volcanoCameo } from "./sponsors/volcanoCameo";
import { filterAirCameos } from "./sponsors/airCameoEligibility";
import {
  availableReplayCameos,
  journeyCameoOf,
  journeyTunnelCameos,
  type ReplayCameo,
  type ReplayCameoLane,
} from "./sponsors/cameoSchedule";
import {
  journeyCameoInMatch,
  rememberReplayCameo,
  replayCameoInMatch,
} from "./sponsors/replayCameoHistory";

type ReplayProps = Pick<RoomRoundProps, "state" | "me"> & { revealed: TolerantResult | null };

export function useRoomReplay({ state, me, revealed }: ReplayProps, item?: SabotageKind) {
  const launch = exactLocalLaunch(state, me?.id);
  const { code, hostId, round, rounds, matchSeed, matchSerial, targetIds } = state;
  const match = hashSeed(JSON.stringify([code, hostId, matchSerial, matchSeed, targetIds]));
  const replay = useMemo(() => {
    if (!launch || !revealed || revealed.raw.status === "no-shot") return;
    const shot = scoredPresentation(
      {
        launcher: launch.launcherId,
        power: launch.power,
        elevation: launch.elevationDeg,
        mode: revealed.raw.mode,
        scenery: roundScenery(round),
      },
      revealed.adjusted,
    );
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return shot;
    if (!item) return replayWithGags(shot, match, round, rounds, matchSeed ?? 0);
    return item === "goose-inspector" ? shot : { ...shot, sabotage: item };
  }, [launch, revealed, round, rounds, matchSeed, match, item]);
  function rememberCameo(id: ReplayCameo, lane: ReplayCameoLane): void {
    rememberReplayCameo(match, round, id, lane);
  }
  return { replay, rememberCameo };
}

export function replayWithGags(
  shot: ReturnType<typeof scoredPresentation>,
  match: number,
  round: number,
  rounds: number,
  seed: number,
) {
  const normal = filterAirCameos(
    availableReplayCameos(shot.mode, shot.arrivalTerrain),
    shot.cinematic?.track,
  );
  const rare = volcanoCameo(shot, match, round);
  const options = rare ? [...normal, rare] : normal;
  const cameo = replayCameoInMatch(match, round, rounds, seed, options, rare);
  const fallback = options.filter((id) => id !== cameo && isLightReplayGag(id));
  const fallbackCameo = cameo && replayCameoInMatch(match, round, rounds, seed, fallback);
  const builtInCameo =
    shot.mode === "flight" && replayCameoInMatch(match, round, rounds, seed, [pocketMapCameo]);
  const journeyCameo = bonusJourney(
    shot,
    !cameo || Boolean(journeyCameoOf(cameo)),
    match,
    round,
    rounds,
    seed,
  );
  return { ...shot, cameo, fallbackCameo, builtInCameo: builtInCameo || undefined, journeyCameo };
}

function bonusJourney(
  shot: ReturnType<typeof scoredPresentation>,
  landingAvailable: boolean,
  match: number,
  round: number,
  rounds: number,
  seed: number,
) {
  const land = landingAvailable && dinosaurLandingAllowed(shot.arrivalTerrain);
  const choices =
    shot.mode === "flight"
      ? filterAirCameos(
          ["fizz", broomChaseCameo, ...(land ? [dinosaurCameo] : []), ...AIR_CAMEOS],
          shot.cinematic?.track,
        ).flatMap((id) => journeyCameoOf(id) ?? [])
      : journeyTunnelCameos;
  return journeyCameoInMatch(match, round, rounds, seed, choices);
}
