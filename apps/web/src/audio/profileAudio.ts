/** A quiet soundtrack lease and short, preference-aware sounds for profile galleries. */
import { useEffect } from "react";
import { lobbyMusic, playCue, warmAudio } from "./gameAudio";
import type { CueId } from "./cueIds";

const cues = {
  open: ["profile_open", 0.26],
  tab: ["profile_tab", 0.19],
  equip: ["profile_equip", 0.3],
  catch: ["profile_catch", 0.23],
} as const satisfies Record<string, readonly [CueId, number]>;

export function playProfileCue(kind: keyof typeof cues): void {
  const [sound, gain] = cues[kind];
  playCue(sound, { gain });
}

export function profileAudioPhase(phase: string): boolean {
  return phase === "lobby" || phase === "complete";
}

export function useProfileAudio(open: boolean, phase: string): void {
  const enabled = open && profileAudioPhase(phase);
  useEffect(() => {
    if (!enabled) return;
    const release = lobbyMusic("profile");
    playProfileCue("open");
    warmAudio(["profile_tab", "profile_equip", "profile_catch"]);
    return release;
  }, [enabled]);
}
