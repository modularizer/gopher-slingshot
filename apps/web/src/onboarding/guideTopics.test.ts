/** The optional walkthroughs have stable, shareable links. */
import { describe, expect, it } from "vitest";
import { guideTopicHref, initialGuideTopic, type GuideTopic } from "./GuideTopics";

describe("guide topic links", () => {
  it("round trips every named topic through the standalone guide query", () => {
    const topics: GuideTopic[] = [
      "launch-dig",
      "trivia",
      "custom-course",
      "multiplayer",
      "calibration",
      "aiming-globe",
      "offline",
      "connection",
      "making-of",
    ];
    for (const topic of topics) {
      const href = new URL(guideTopicHref(topic), "https://game.example");
      expect(href.pathname.endsWith("/street-view-lab/guide.html")).toBe(true);
      expect(initialGuideTopic(href.search)).toBe(topic);
    }
  });

  it("uses the index for absent or unrecognized topic values", () => {
    expect(guideTopicHref()).toContain("?help=faq");
    for (const search of ["", "?help=faq", "?help=bad", "?help=Calibrate%20Compass"]) {
      expect(initialGuideTopic(search)).toBeUndefined();
    }
  });
});
