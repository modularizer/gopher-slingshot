/** Scenic eligibility uses the submitted flight, never the target city or score. */
import { expect, it } from "vitest";
import type { EngineFlightTrack } from "../gopher/engineFlightTrack";
import type { ReplayCameo } from "./cameoSchedule";
import { filterAirCameos } from "./airCameoEligibility";

const options: readonly ReplayCameo[] = [
  "orbital-sandwich",
  "space-window-wash",
  "window-seat",
  "carry-on-bird",
  "ufo-rescue",
];

function track(peak: number): EngineFlightTrack {
  return {
    durationSeconds: 3,
    points: [25, peak, 40].map((heightMeters, seconds) => ({
      heightMeters,
      seconds,
      eastMeters: 0,
      forwardMeters: seconds,
    })),
  };
}

it("allows only the scenic bands the actual flight reaches", () => {
  expect(filterAirCameos(options, undefined)).toEqual(["ufo-rescue"]);
  expect(filterAirCameos(options, track(505))).toEqual(["carry-on-bird", "ufo-rescue"]);
  expect(filterAirCameos(options, track(9_000))).toEqual([
    "window-seat",
    "carry-on-bird",
    "ufo-rescue",
  ]);
  expect(filterAirCameos(options, track(85_000))).toEqual(options);
});

it("keeps the coffee break out of low and missing flight tracks", () => {
  expect(filterAirCameos(["cloud-cup"], undefined)).toEqual([]);
  expect(filterAirCameos(["cloud-cup"], track(2524))).toEqual([]);
  expect(filterAirCameos(["cloud-cup"], track(2525))).toEqual(["cloud-cup"]);
});
