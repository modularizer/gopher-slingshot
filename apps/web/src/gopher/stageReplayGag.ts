/** Never wait for a gag. Lock the normal or embellished scene at the cinematic handoff. */
import { allowOptionalGag, isLightReplayGag } from "../sponsors/gagBudget";
import { replayGagReady } from "../sponsors/optionalReplayGags";
import type { ReplayCameo } from "../sponsors/cameoSchedule";
import type { LaunchPresentation } from "./launchPresentation";
import type { StageInput } from "./stageInput";
import type { LaunchCue } from "./launcherMotion";
import { spliceSeconds } from "./cinematicDirector";

function omitGag(shot: LaunchPresentation | undefined): LaunchPresentation | undefined {
  return shot?.cameo ? { ...shot, cameo: undefined } : shot;
}

export function stageReplayGag(ready: (id: ReplayCameo) => boolean = replayGagReady) {
  let source: LaunchPresentation | undefined;
  let standard: LaunchPresentation | undefined;
  let choice: LaunchPresentation | undefined;
  return (
    shot: LaunchPresentation | undefined,
    handoff: boolean,
    permitted: boolean,
    pressure = false,
  ): LaunchPresentation | undefined => {
    if (source !== shot) {
      source = shot;
      standard = omitGag(shot);
      choice = undefined;
    }
    if (!shot?.cameo) return shot;
    if (handoff && !choice) choice = (permitted && selectCameo(shot, pressure, ready)) || standard;
    return choice ?? standard;
  };
}

function selectCameo(
  shot: LaunchPresentation,
  pressure: boolean,
  ready: (id: ReplayCameo) => boolean,
): LaunchPresentation | undefined {
  if (shot.cameo && (!pressure || isLightReplayGag(shot.cameo)) && ready(shot.cameo)) return shot;
  const fallback = shot.fallbackCameo;
  if (fallback && isLightReplayGag(fallback) && ready(fallback))
    return { ...shot, cameo: fallback };
  return undefined;
}

export function chooseReplayInput(
  choose: ReturnType<typeof stageReplayGag>,
  input: StageInput,
  cue: LaunchCue,
  elapsed: number,
  renderPressure: boolean,
): StageInput {
  const shot = input.presentation;
  if (!shot?.cameo) {
    choose(shot, false, false);
    return input;
  }
  const handoff = Boolean(shot.cinematic) && elapsed >= spliceSeconds(cue, shot);
  const permitted = allowOptionalGag(input.reducedMotion);
  const presentation = choose(shot, handoff, permitted, renderPressure);
  return presentation === shot ? input : { ...input, presentation };
}
