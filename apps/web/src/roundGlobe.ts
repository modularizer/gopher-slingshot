/** The shared reveal keeps the shot order and exact round scores. */
import { approximateGlobePath } from "./approximateGlobePath";
import type { PublicMiss } from "./privacyShotProjection";
import { exactLocalLaunch } from "./privateLaunchResult";
import { measureAim, type PhysicalResult } from "@gopher/engine";
import type { MatchGlobeShot } from "./matchGlobeScene";
import type { Place } from "./locations";
import { resolveOrigin } from "./launchOrigins";
import { defaultRoundGlobeMode, type RoundGlobeMode } from "./roundGlobeMode";
import { defaultResultDelays, type ResultDelays } from "./resultDelays";
import type { RoundScore, RoomState } from "./room";
import { roomPlayerColors } from "./roomMatchColors";
import { roomShotOrigin } from "./roomOrigins";
import { reconstructRoomShot } from "./roomShotReplay";

export interface RoundGlobeShot extends MatchGlobeShot {
  score: number;
  player: string;
  playerId: string;
  fired: boolean;
  missMeters?: number | null | undefined;
  headingErrorDeg?: number | undefined;
  publicMiss?: PublicMiss | undefined;
}

/** Apply viewer-relative emphasis without altering shot order, names or identity colors. */
export function markLocalRoundShot(
  shots: readonly RoundGlobeShot[] | undefined,
  localId: string | undefined,
): readonly RoundGlobeShot[] | undefined {
  if (!localId || !shots?.some((shot) => shot.playerId === localId)) return shots;
  return shots.map((shot) => (shot.playerId === localId ? { ...shot, local: true } : shot));
}

function globeLaunch(
  state: RoomState,
  shot: RoundScore | undefined,
  id: string,
  localId: string | undefined,
) {
  const local = id === localId ? exactLocalLaunch(state, id) : undefined;
  return { launch: local ?? shot?.launch, publicShot: local ? undefined : shot?.publicShot };
}

export function roundGlobeInputs(state: RoomState, target: Place, localId?: string) {
  const colors = roomPlayerColors(state);
  const shots = new Map(state.results.map((shot) => [shot.playerId, shot]));
  // Reveal paced by submission order; unsubmitted active players go last.
  const ids = [
    ...state.results.map(({ playerId }) => playerId),
    ...state.players
      .filter((player) => !player.spectator && !shots.has(player.id))
      .map(({ id }) => id),
  ];
  return ids.map((id, index) => {
    const shot = shots.get(id);
    const { launch, publicShot } = globeLaunch(state, shot, id, localId);
    return {
      round: index + 1,
      playerId: id,
      color: colors.get(id),
      player: state.players.find((player) => player.id === id)?.name ?? "Player",
      origin: resolveOrigin(roomShotOrigin(state, launch)) ?? target,
      target,
      launch,
      publicShot,
      score: shot?.score ?? 0,
      missMeters: shot?.missMeters,
      tolerance: state.toleranceDegrees,
      scoringRule: state.scoringRule,
    };
  });
}

type RoundGlobeInput = ReturnType<typeof roundGlobeInputs>[number];

export function buildRoundGlobeShot(input: RoundGlobeInput): RoundGlobeShot {
  return buildRoundGlobeEntry(input, false);
}

export function buildRoundLanding(input: RoundGlobeInput): RoundGlobeShot {
  return buildRoundGlobeEntry(input, true);
}

function buildRoundGlobeEntry(input: RoundGlobeInput, landingOnly: boolean): RoundGlobeShot {
  if (input.publicShot) return approximateRoundGlobeEntry(input, input.publicShot, landingOnly);
  const result = input.launch
    ? reconstructRoomShot(
        input.launch,
        input.origin,
        input.target,
        input.tolerance,
        input.scoringRule,
      )?.adjusted
    : undefined;
  return {
    round: input.round,
    player: input.player,
    playerId: input.playerId,
    color: input.color,
    fired: Boolean(input.launch),
    origin: input.origin.point,
    originName: input.origin.name,
    target: input.target.point,
    targetName: input.target.name,
    score: input.score,
    missMeters: input.missMeters,
    headingErrorDeg: roundHeadingError(input, result),
    mode: result?.mode,
    landing: result?.landing,
    trajectory: landingOnly || result?.status === "no-shot" ? undefined : result?.trajectory,
  };
}

function approximateRoundGlobeEntry(
  input: RoundGlobeInput,
  shot: NonNullable<RoundGlobeInput["publicShot"]>,
  landingOnly: boolean,
): RoundGlobeShot {
  return {
    round: input.round,
    player: input.player,
    playerId: input.playerId,
    color: input.color,
    fired: true,
    origin: input.origin.point,
    originName: shot.originName,
    target: input.target.point,
    targetName: input.target.name,
    score: input.score,
    missMeters: input.missMeters,
    approximate: true,
    landing: shot.landing,
    publicMiss: shot.miss,
    trajectory: !landingOnly ? projectedPath(input, shot) : undefined,
  };
}

function projectedPath(input: RoundGlobeInput, shot: NonNullable<RoundGlobeInput["publicShot"]>) {
  if (!shot.landing) return undefined;
  return approximateGlobePath(input.origin.point, shot.landing);
}

function roundHeadingError(
  input: ReturnType<typeof roundGlobeInputs>[number],
  result: PhysicalResult | undefined,
) {
  if (!input.launch || !result || result.status === "no-shot") return undefined;
  return (
    result.aimError?.headingDegrees ??
    measureAim(
      result.start,
      input.target.point,
      result.landing ?? input.target.point,
      input.launch.azimuthDeg,
    ).headingDegrees
  );
}

/** Milliseconds from the first trace until `roundGlobeBeat` reports done. */
export function roundGlobeTotalMs(
  count: number,
  reduced: boolean,
  mode: RoundGlobeMode = defaultRoundGlobeMode,
  holdSeconds: ResultDelays["globeSeconds"] = defaultResultDelays.globeSeconds,
): number {
  const finalHold = holdSeconds * 1000;
  if (mode === "simultaneous") return (reduced ? 700 : 2100) + finalHold;
  const draw = reduced ? 500 : count > 10 ? 760 : 1350;
  const hold = count > 10 ? 790 : 1200;
  return Math.max(0, count - 1) * (draw + hold) + draw + finalHold;
}

export function roundGlobeBeat(
  elapsed: number,
  count: number,
  reduced: boolean,
  mode: RoundGlobeMode = defaultRoundGlobeMode,
  holdSeconds: ResultDelays["globeSeconds"] = defaultResultDelays.globeSeconds,
) {
  const finalHold = holdSeconds * 1000;
  if (mode === "simultaneous") {
    const draw = reduced ? 700 : 2100;
    const progress = Math.min(1, elapsed / draw);
    return {
      index: 0,
      progress,
      awarded: progress === 1,
      done: elapsed >= draw + finalHold,
    };
  }
  const draw = reduced ? 500 : count > 10 ? 760 : 1350;
  const hold = count > 10 ? 790 : 1200;
  const step = draw + hold;
  const last = Math.max(0, count - 1);
  const index = Math.min(last, Math.floor(elapsed / step));
  const local = elapsed - index * step;
  const progress = Math.min(1, local / draw);
  return {
    index,
    progress,
    awarded: progress === 1,
    done: count === 0 || (index === last && local >= draw + finalHold),
  };
}

/** Keep the clock and the reveal's last hold on a single authoritative timing plan. */
function revealTimings(
  count: number,
  reduced: boolean,
  mode: RoundGlobeMode,
  holdSeconds: ResultDelays["globeSeconds"],
  hasTrajectory: boolean,
) {
  const interval = reduced ? 850 : 1250;
  const extras = hasTrajectory ? 3 : 2;
  const total = roundGlobeTotalMs(count, reduced, mode, holdSeconds);
  const trace = total - holdSeconds * 1000;
  // Short holds cover the detail beats and final pause instead of stacking another delay.
  if (holdSeconds <= 3) {
    return { first: trace, interval: (holdSeconds * 1000) / (extras + 2), duration: total };
  }
  const first = Math.max(trace, total - extras * interval);
  const podiumHold = reduced ? 1350 : 2850;
  return { first, interval, duration: first + extras * interval + podiumHold };
}

/** Every beat gets enough time to be read even when the host selects a short globe hold. */
export function roundRevealBeat(
  elapsed: number,
  count: number,
  reduced: boolean,
  mode: RoundGlobeMode,
  holdSeconds: ResultDelays["globeSeconds"],
  hasTrajectory: boolean,
): { step: number; done: boolean; durationMs: number } {
  const {
    first,
    interval,
    duration: durationMs,
  } = revealTimings(count, reduced, mode, holdSeconds, hasTrajectory);
  if (elapsed < first) return { step: 0, done: false, durationMs };
  const beats = hasTrajectory ? [1, 2, 3, 4] : [1, 3, 4];
  const index = Math.min(beats.length - 1, Math.floor((elapsed - first) / interval));
  return { step: beats[index] ?? 4, done: elapsed >= durationMs, durationMs };
}
