/** Lock the normal or embellished scene at handoff, without waiting on an optional download. */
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

function hasGag(shot: LaunchPresentation | undefined): shot is LaunchPresentation {
  return Boolean(shot?.cameo || shot?.builtInCameo);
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
    downloads = permitted,
  ): LaunchPresentation | undefined => {
    if (source !== shot) {
      source = shot;
      standard = omitGag(shot);
      choice = undefined;
    }
    if (!hasGag(shot)) return shot;
    if (handoff && !choice) {
      const selected = permitted ? selectCameo(shot, pressure, downloads, ready) : undefined;
      choice = selected ?? standard;
    }
    return choice ?? standard;
  };
}

function selectCameo(
  shot: LaunchPresentation,
  pressure: boolean,
  downloads: boolean,
  ready: (id: ReplayCameo) => boolean,
): LaunchPresentation | undefined {
  const optional = downloads && playableOptional(shot, pressure, ready);
  const cameo = optional || shot.builtInCameo;
  if (!cameo) return;
  return cameo === shot.cameo ? shot : { ...shot, cameo };
}

function playableOptional(
  shot: LaunchPresentation,
  pressure: boolean,
  ready: (id: ReplayCameo) => boolean,
): ReplayCameo | undefined {
  if (shot.cameo && (!pressure || isLightReplayGag(shot.cameo)) && ready(shot.cameo))
    return shot.cameo;
  const fallback = shot.fallbackCameo;
  return fallback && isLightReplayGag(fallback) && ready(fallback) ? fallback : undefined;
}

export function chooseReplayInput(
  choose: ReturnType<typeof stageReplayGag>,
  input: StageInput,
  cue: LaunchCue,
  elapsed: number,
  renderPressure: boolean,
): StageInput {
  const shot = input.presentation;
  if (!hasGag(shot)) {
    choose(shot, false, false);
    return input;
  }
  const handoff = Boolean(shot.cinematic) && elapsed >= spliceSeconds(cue, shot);
  const permitted = !input.reducedMotion && !document.hidden;
  const downloads = allowOptionalGag(input.reducedMotion);
  const presentation = choose(shot, handoff, permitted, renderPressure, downloads);
  return presentation === shot ? input : { ...input, presentation };
}
