/** Play short cues at audiovisual edges and keep continuous beds scoped to their film. */
import type { CueId } from "./cueIds";
import { playCue, sceneBed, warmAudio } from "./gameAudio";

export const replayWarmCues: readonly CueId[] = [
  "draw",
  "shot_lock",
  "sling_snap",
  "launch_cry",
  "weightless_bell",
  "loop_air",
  "loop_tunnel",
  "sea_hit",
  "dirt_hit",
  "soil_pop",
  "jingle_score",
  "jingle_ready",
  "podium_shove",
  "podium_bumped",
  "jingle_first",
];

export function soundTimeline() {
  let previous = -0.001;
  let from = previous;
  const fired = new Set<string>();
  return {
    step(seconds: number): boolean {
      from = previous;
      previous = seconds;
      return (
        seconds > from &&
        seconds - from < 0.26 &&
        (typeof document === "undefined" || !document.hidden)
      );
    },
    at(seconds: number | undefined, id: CueId, options?: Parameters<typeof playCue>[1]): void {
      if (seconds !== undefined && from < seconds && previous >= seconds && !fired.has(id)) {
        fired.add(id);
        playCue(id, options);
      }
    },
  };
}

export function replaySound(bed: CueId) {
  const clock = soundTimeline();
  const loop = sceneBed(bed);
  return { ...clock, ...loop };
}

export function rescueCue(terrain: string | undefined): CueId | undefined {
  switch (terrain) {
    case "ocean":
      return "rescue_helicopter";
    case "open":
      return "rescue_tractor";
    case "snow":
      return "rescue_skis";
    case "mountain":
      return "rescue_hoist";
    case "forest":
    case "dry":
      return "rescue_pickup";
    default:
      return undefined;
  }
}

export function impactCue(terrain: string | undefined, building: boolean): CueId {
  switch (terrain) {
    case "ocean":
      return "sea_hit";
    case "forest":
      return "forest_hit";
    case "snow":
      return "snow_hit";
  }
  return building ? "urban_hit" : "dirt_hit";
}

export function stageCues(): void {
  warmAudio(replayWarmCues);
}
