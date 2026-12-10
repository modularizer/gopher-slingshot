/** Lock the normal or embellished scene at handoff, without waiting on an optional download. */
import { allowOptionalGag, isLightReplayGag } from "../sponsors/gagBudget";
import { replayGagReady } from "../sponsors/optionalReplayGags";
import { journeyCameoOf, type ReplayCameo } from "../sponsors/cameoSchedule";
import {
  dinosaurCameo,
  dinosaurLandingAllowed,
  pocketMapCameo,
} from "../sponsors/apex/apexGagTiming";
import type { LaunchPresentation } from "./launchPresentation";
import type { StageInput } from "./stageInput";
import type { LaunchCue } from "./launcherMotion";
import { spliceSeconds } from "./cinematicDirector";

function omitGag(shot: LaunchPresentation | undefined): LaunchPresentation | undefined {
  return shot && (shot.cameo || shot.journeyCameo)
    ? { ...shot, cameo: undefined, journeyCameo: undefined }
    : shot;
}

function hasGag(shot: LaunchPresentation | undefined): shot is LaunchPresentation {
  return Boolean(shot?.cameo || shot?.builtInCameo || shot?.journeyCameo);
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
  const optional = downloads ? playableOptional(shot, pressure, ready) : undefined;
  const cameo = optional ?? (shot.journeyCameo ? undefined : shot.builtInCameo);
  const journeyCameo = journeyCameoOf(cameo)
    ? undefined
    : playableJourney(shot, pressure, downloads, ready);
  if (!cameo && !journeyCameo) return;
  return cameo === shot.cameo && journeyCameo === shot.journeyCameo
    ? shot
    : { ...shot, cameo, journeyCameo };
}

function playableJourney(
  shot: LaunchPresentation,
  pressure: boolean,
  downloads: boolean,
  ready: (id: ReplayCameo) => boolean,
) {
  const id = shot.journeyCameo;
  if (!id) return;
  if (id === dinosaurCameo && !dinosaurLandingAllowed(shot.arrivalTerrain)) return pocketMapCameo;
  if (downloads && (!pressure || isLightReplayGag(id)) && ready(id)) return id;
  return shot.mode === "flight" ? pocketMapCameo : undefined;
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

export function noteJourneyCameos(
  canvas: HTMLCanvasElement,
  shot: LaunchPresentation,
  opts: StageInput,
): void {
  if (shot.cameo) {
    canvas.dataset.cameo = shot.cameo;
    opts.onReplayCameo?.(shot.cameo, "primary");
  }
  if (shot.journeyCameo) {
    canvas.dataset.journeyCameo = shot.journeyCameo;
    opts.onReplayCameo?.(shot.journeyCameo, "journey");
  }
}
