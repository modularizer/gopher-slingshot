/** Guard shared skip-button semantics and its actual, bounded remaining-time display. */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdvanceCountdownButton, countdownDisplay } from "./AdvanceCountdownButton";

describe("advance countdown button", () => {
  it("rounds up seconds and clamps progress before and after the timed action", () => {
    expect(countdownDisplay(4001, 8000)).toEqual({ seconds: 5, fraction: 4001 / 8000 });
    expect(countdownDisplay(8100, 8000)).toEqual({ seconds: 9, fraction: 1 });
    expect(countdownDisplay(-10, 8000)).toEqual({ seconds: 0, fraction: 0 });
  });

  it("keeps the action name stable while describing and showing the timed skip", () => {
    const markup = renderToStaticMarkup(
      createElement(AdvanceCountdownButton, {
        label: "Show results",
        onClick: () => undefined,
        remainingMs: 2200,
        durationMs: 4000,
      }),
    );
    expect(markup).toContain('aria-label="Show results"');
    expect(markup).toContain('aria-description="Advances automatically in 3 seconds"');
    expect(markup).toContain('advance-countdown-seconds" aria-hidden="true">3s');
    expect(markup).toContain("--advance-remaining:0.55");
  });

  it("does not invent a countdown when waiting on an event without a deadline", () => {
    const markup = renderToStaticMarkup(
      createElement(AdvanceCountdownButton, {
        label: "Next round",
        onClick: () => undefined,
        deadline: null,
      }),
    );
    expect(markup).not.toContain("advance-countdown-bar");
    expect(markup).not.toContain("advance-countdown-seconds");
  });
});
