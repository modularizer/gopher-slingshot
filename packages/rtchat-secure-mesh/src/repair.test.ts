/** Validate tail recovery without flooding more copies or resetting a timeout on partial progress. */
import { expect, it } from "vitest";
import { MeshRepairWindow } from "./index";

it("holds a spare neighbor until the first request times out, then stops", () => {
  const window = new MeshRepairWindow();
  const offers = [
    { seat: "slower", rttMs: 100 },
    { seat: "primary", rttMs: 40 },
  ];
  expect(window.request("score-page:3", offers, 0)).toEqual({ status: "request", seat: "primary" });
  expect(window.request("score-page:3", offers, 149)).toEqual({ status: "waiting" });
  expect(window.request("score-page:3", offers, 150)).toEqual({
    status: "request",
    seat: "slower",
  });
  expect(window.request("score-page:3", offers, 500)).toEqual({ status: "exhausted" });
});

it("doesn't retry the same neighbor when no alternate exists", () => {
  const window = new MeshRepairWindow();
  const offers = [{ seat: "only", rttMs: 1 }];
  expect(window.request("scores", offers, 0).status).toBe("request");
  expect(window.request("scores", offers, 180).status).toBe("no-peer");
  window.received("scores");
  expect(window.request("another-page", offers, 190).status).toBe("request");
});
