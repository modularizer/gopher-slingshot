/** The sound comes from a genuine impulse, never from sampling a sine-wave threshold. */
import { describe, expect, it, vi } from "vitest";
import { handheldWobbleAudio } from "./handheldWobbleAudio";

describe("handheld wobble audio", () => {
  it("plays the small jolt at the delayed visual start and a distinct strong bounce", () => {
    const play = vi.fn();
    const sound = handheldWobbleAudio(75, play);
    sound.impact(0.034, 10);
    sound.frame(84, true);
    expect(play).not.toHaveBeenCalled();
    sound.frame(97, true);
    sound.frame(110, true);
    expect(play.mock.calls).toEqual([["wobble_jolt", 0.38]]);
    sound.impact(0.15, 650);
    sound.frame(733, true);
    expect(play.mock.calls).toEqual([
      ["wobble_jolt", 0.38],
      ["wobble_sustain", 0.55],
    ]);
  });

  it("does not chatter, replay stale hits, or play suppressed sounds later", () => {
    const play = vi.fn();
    const sound = handheldWobbleAudio(0, play);
    sound.impact(0.15, 0);
    sound.frame(17, false);
    sound.frame(30, true);
    sound.impact(0.15, 80);
    sound.frame(700, true);
    expect(play).not.toHaveBeenCalled();
    sound.impact(0.15, 720);
    sound.frame(732, true);
    sound.impact(0.15, 900);
    sound.frame(908, true);
    expect(play).toHaveBeenCalledTimes(1);
    sound.reset();
    sound.impact(0.15, 930);
    sound.frame(934, true);
    expect(play).toHaveBeenCalledTimes(2);
  });
});
