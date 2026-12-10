/** Verify that the live and waiting aim screens cannot reveal the trivia destination. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AimCalibrator } from "./aimCalibrator";
import { placeById } from "./locations";
import type { TargetDetail } from "./placeDisplay";
import { getTriviaQuestion } from "./places/triviaClues";
import { tabStorage } from "./tabStorage";
import { createRoom } from "./room";
import { RoomRound, type RoomRoundProps } from "./RoomRound";

vi.mock("./Slingshot", () => ({
  Slingshot: ({ launcherId, targetMeters }: { launcherId: string; targetMeters?: number }) =>
    createElement("div", {
      "data-launcher": launcherId,
      "data-range-hint": targetMeters ?? "none",
    }),
}));

vi.mock("./AimGlobeControl", () => ({ AimGlobeControl: () => "TARGET GLOBE" }));
vi.mock("./DestinationView", () => ({ DestinationView: () => "TARGET PHOTO" }));
vi.mock("./calibrationUrl", () => ({ urlCalibrationStep: () => undefined }));

function renderTurn(
  modeId: string,
  waiting = false,
  motionTracking = false,
  targetDetail: TargetDetail = "full",
  readClue = true,
): string {
  const origin = placeById("london");
  const target = placeById("lake-victoria");
  if (!origin || !target) throw new Error("Missing trivia test places");
  const state = { ...createRoom("trivia", "host", "Host"), modeId, phase: "aim" as const };
  const noop = (): void => undefined;
  const props: RoomRoundProps = {
    state: { ...state, placeDisplay: { target: targetDetail, origin: "full" } },
    origin,
    target,
    me: state.players[0],
    myShotSent: waiting,
    launcherId: "region",
    heading: 0,
    elevation: 18,
    power: 0,
    planning: false,
    planningMessage: "",
    motionEnabled: motionTracking,
    motionTracking,
    motionMessage: "",
    calibrator: {} as AimCalibrator,
    showResults: false,
    ownLocation: false,
    onLauncher: noop,
    onHeading: noop,
    onElevation: noop,
    onPower: noop,
    onFire: noop,
    onMotionOff: noop,
    onReveal: noop,
    onNextRound: noop,
    onReviewReady: noop,
  };
  if (readClue)
    tabStorage.setItem(
      "gopher-trivia-intro-seen",
      [state.code, state.matchSerial, state.matchSeed, state.round, 0].join(":"),
    );
  try {
    return renderToStaticMarkup(createElement(RoomRound, props))
      .replaceAll("&#x27;", "'")
      .replaceAll("&quot;", '"');
  } finally {
    tabStorage.removeItem("gopher-trivia-intro-seen");
  }
}

describe("trivia before reveal", () => {
  it("keeps the real scene inert while overlaying the clue", () => {
    const intro = renderTurn("trivia", false, false, "full", false);
    expect(intro).toContain("Start aiming");
    expect(intro).toContain("data-scene-audio-toggle");
    expect(intro).not.toContain("Read questions aloud");
    expect(intro).toContain('data-trivia-reading="true"');
    expect(intro).toContain('inert=""');
    expect(intro).not.toMatch(/Lake Victoria|TARGET PHOTO|TARGET GLOBE/);
    expect(intro).toContain(getTriviaQuestion("trivia", "lake-victoria"));
  });

  it.each([false, true])("shows only the clue with motion tracking %s", (motionTracking) => {
    const html = renderTurn("trivia", false, motionTracking);
    expect(html).toContain(getTriviaQuestion("trivia", "lake-victoria"));
    expect(html).toContain('data-launcher="planet"');
    expect(html).toContain('data-range-hint="none"');
    expect(html).not.toContain("data-trivia-reading");
    expect(html).not.toMatch(/Lake Victoria|TARGET GLOBE|TARGET PHOTO/);
  });

  it("overrides the lobby’s picture clue setting", () => {
    expect(renderTurn("world", false, false, "pano")).toContain("TARGET PHOTO");
    expect(renderTurn("trivia", false, false, "pano")).not.toContain("TARGET PHOTO");
  });

  it("keeps the answer hidden while waiting for other players", () => {
    const html = renderTurn("trivia", true);
    expect(html).toContain(getTriviaQuestion("trivia", "lake-victoria"));
    expect(html).not.toContain("Lake Victoria");
  });

  it("leaves normal rounds and their aiming aids alone", () => {
    const html = renderTurn("world");
    expect(html).toContain("Lake Victoria");
    expect(html).toContain("TARGET GLOBE");
    expect(html).not.toContain('data-range-hint="none"');
    expect(html).not.toContain("data-trivia-reading");
  });
});
