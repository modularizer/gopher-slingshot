/** Both verdicts cut to the claimant and motion fits inside the courtroom scene. */
import { describe, expect, it } from "vitest";
import { courtEndSeconds, courtStrikeSeconds } from "./courtroomMotion";
import { courtReactionPose, courtReactionSeconds } from "./courtroomReaction";

describe("courtroom reaction", () => {
  it("starts after the gavel and celebrates a cookie or slumps at a denial", () => {
    expect(courtReactionSeconds).toBeGreaterThan(courtStrikeSeconds);
    expect(courtEndSeconds - courtReactionSeconds).toBeGreaterThan(2);
    const beat = courtReactionSeconds + 0.47;
    expect(courtReactionPose(beat, "cookie")).toMatchObject({ lost: false });
    expect(courtReactionPose(beat, "cookie").lift).toBeGreaterThan(0.1);
    expect(courtReactionPose(beat, "glitch")).toMatchObject({ lost: true });
    expect(courtReactionPose(beat, "glitch").pitch).toBeGreaterThan(0.15);
  });
});
