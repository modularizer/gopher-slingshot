/** Survey answers fit the existing report protocol and unanswered ratings stay omitted. */
import { describe, expect, it } from "vitest";
import { ratingCommentLength, ratingReportText } from "./ratingReport";
import { descriptionLength } from "./feedbackReceiver";

describe("game feedback survey", () => {
  it("preserves chosen ratings and comments without scoring unused features", () => {
    expect(ratingReportText({ art: 5, game: 4, text: 0, voice: 3 }, "  Good round. ")).toBe(
      "Artwork: 5/5\nGameplay: 4/5\nVoice chat: 3/5\n\nGood round.",
    );
  });

  it("permits ratings only or comments only, and refuses an empty draft", () => {
    expect(ratingReportText({ performance: 2 }, "")).toBe("App performance: 2/5");
    expect(ratingReportText({ bugs: 5 }, "")).toBe("Bugginess: 5/5");
    expect(ratingReportText({}, "Loved it")).toBe("Loved it");
    expect(ratingReportText({ art: 0 }, " ")).toBe("");
  });

  it("fits the receiver’s existing description limit", () => {
    const report = ratingReportText(
      { art: 1, game: 2, text: 3, voice: 4, performance: 5, bugs: 2 },
      "a".repeat(ratingCommentLength + 1000),
    );
    expect(report.length).toBeLessThanOrEqual(descriptionLength);
  });
});
