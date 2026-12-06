/** Let the movement of each podium actor drive the shove, climb and cheer cues. */
import { podiumBeats, type podiumCast } from "../gopher/podiumChoreography";
import { playCue } from "./gameAudio";
type Actor = ReturnType<typeof podiumCast>[number];

function actorCues(actor: Actor, profile: number, crosses: (at: number) => boolean): void {
  if (actor.fromSlot === actor.toSlot) return;
  const { land, climb, settle } = podiumBeats(actor);
  if (actor.bumped && crosses(actor.start)) {
    playCue("podium_shove", { gain: 0.46 });
    playCue("podium_bumped", { gain: 0.39, profile });
  }
  if (actor.bumped && crosses(land)) playCue("podium_thud");
  if (actor.toSlot < 0) return;
  if (crosses(climb)) playCue("podium_climb", { gain: 0.29, profile });
  if (actor.celebration && crosses(settle)) settleCue(actor, profile);
}

function settleCue(actor: Actor, profile: number): void {
  const first = actor.toSlot === 0;
  if (first && !actor.bumped) playCue("jingle_first", { gain: 0.36 });
  playCue(actor.bumped ? "podium_sulk" : first ? "podium_top" : "podium_rise", {
    gain: 0.35,
    profile,
  });
}

export function podiumAudio(actors: readonly Actor[]) {
  let prior = -0.01;
  return (elapsed: number, audible: boolean): void => {
    if (audible && !document.hidden && elapsed - prior < 0.27) {
      const crossed = (at: number): boolean => prior < at && elapsed >= at;
      actors.forEach((actor, i) => {
        actorCues(actor, i, crossed);
      });
    }
    prior = elapsed;
  };
}
