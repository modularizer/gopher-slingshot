/** Scored rounds reveal known shots in order and never plot a made-up path. */
import { submitRoom } from "./roomScoring";
import { describe, expect, it } from "vitest";
import { createRoom, joinRoom, revealRoom, startRoom } from "./room";
import { decodePeerMessage } from "./peerValidation";
import { configureRoundGlobe } from "./roundGlobeMode";
import { defaultResultDelays } from "./resultDelays";
import { places } from "./locations";
import {
  buildRoundGlobeShot,
  roundGlobeBeat,
  roundGlobeInputs,
  roundGlobeTotalMs,
  roundRevealBeat,
} from "./roundGlobe";

describe("round globe", () => {
  it("plots the submitter first, then shows a skipped player's zero without a trace", () => {
    const host = "0123456789ab";
    const guest = "abcdef012345";
    const observer = "aaaabcdef012";
    const lobby = joinRoom(
      joinRoom(createRoom("TEST", host, "Milo"), guest, "Hazel", false),
      observer,
      "Observer",
      true,
    );
    const played = startRoom(lobby, 0, 1800000000000);
    const target = places.find(({ id }) => id === played.targetIds[0]);
    if (!target) throw new Error("Expected a round target");
    const shot = {
      launcherId: "planet",
      azimuthDeg: 50,
      elevationDeg: -20,
      power: 1,
    };
    const round = revealRoom(submitRoom(played, guest, shot, 0, 1800000001000));
    const cards = roundGlobeInputs(round, target).map(buildRoundGlobeShot);
    expect(cards.map(({ player }) => player)).toEqual(["Hazel", "Milo"]);
    expect(cards[0]?.trajectory?.length).toBeGreaterThan(1);
    expect(cards[0]?.score).toBe(round.results[0]?.score);
    expect(cards.map(({ missMeters }) => missMeters)).toEqual([
      round.results[0]?.missMeters,
      undefined,
    ]);
    expect(cards.map(({ headingErrorDeg }) => typeof headingErrorDeg)).toEqual([
      "number",
      "undefined",
    ]);
    expect(cards[1]).toMatchObject({ fired: false, score: 0 });
    expect(cards[1]?.trajectory).toBeUndefined();
  });

  it("reveals points only after the trace, and still grows the line under reduced motion", () => {
    expect(roundGlobeBeat(900, 2, false)).toMatchObject({
      index: 0,
      awarded: false,
      done: false,
    });
    expect(roundGlobeBeat(1350, 2, false)).toMatchObject({
      index: 0,
      awarded: true,
    });
    expect(roundGlobeBeat(2550, 2, false)).toMatchObject({
      index: 1,
      awarded: false,
    });
    const hold = defaultResultDelays.globeSeconds * 1000;
    expect(roundGlobeBeat(2550 + 1350 + hold - 1, 2, false).done).toBe(false);
    expect(roundGlobeBeat(2550 + 1350 + hold, 2, false).done).toBe(true);
    expect(roundGlobeBeat(0, 2, true)).toMatchObject({
      index: 0,
      progress: 0,
      awarded: false,
    });
    expect(roundGlobeBeat(250, 2, true).progress).toBe(0.5);
    expect(roundGlobeBeat(500, 2, true).awarded).toBe(true);
  });

  it("draws all paths on a shared clock and holds the scores before the podium", () => {
    const beat = (time: number) => roundGlobeBeat(time, 3, false, "simultaneous");
    expect(beat(0)).toMatchObject({ progress: 0, awarded: false });
    expect(beat(1050)).toMatchObject({ progress: 0.5, awarded: false });
    expect(beat(2100)).toMatchObject({
      progress: 1,
      awarded: true,
      done: false,
    });
    expect(beat(2100 + defaultResultDelays.globeSeconds * 1000).done).toBe(true);
  });

  it("changes only the final score hold, not the drawing or earlier score pacing", () => {
    const ordered = (ms: number) => roundGlobeBeat(ms, 2, false, "sequential", 1);
    expect(ordered(2550)).toMatchObject({ index: 1, progress: 0 });
    expect(ordered(3900)).toMatchObject({
      index: 1,
      progress: 1,
      awarded: true,
    });
    expect(ordered(4899).done).toBe(false);
    expect(ordered(4900).done).toBe(true);
    const simultaneous = (ms: number) => roundGlobeBeat(ms, 2, false, "simultaneous", 10);
    expect(simultaneous(2100)).toMatchObject({
      progress: 1,
      awarded: true,
      done: false,
    });
    expect(simultaneous(12099).done).toBe(false);
    expect(simultaneous(12100).done).toBe(true);
  });

  it("sends the host's lobby choice to peers and preserves it when play starts", () => {
    const lobby = createRoom("TEST", "0123456789ab", "Milo");
    const configured = configureRoundGlobe(lobby, "simultaneous");
    const read = (value: object) =>
      decodePeerMessage("GS1:" + JSON.stringify({ kind: "state", value }));
    expect(read(lobby)).toMatchObject({ kind: "state" });
    expect(read(configured)).toMatchObject({
      kind: "state",
      value: { roundGlobeMode: "simultaneous" },
    });
    expect(read({ ...configured, roundGlobeMode: "random" })).toBeNull();
    const active = startRoom(configured, 0);
    expect(active.roundGlobeMode).toBe("simultaneous");
    expect(configureRoundGlobe(active, "sequential")).toBe(active);
  });
});

describe("incremental round results", () => {
  it("shows every detail and opens results three seconds after the default globe trace", () => {
    const stage = (ms: number) =>
      roundRevealBeat(ms, 8, false, "simultaneous", defaultResultDelays.globeSeconds, true);
    expect([2099, 2100, 2700, 3300, 3900].map((ms) => stage(ms).step)).toEqual([0, 1, 2, 3, 4]);
    expect(stage(5099)).toMatchObject({ done: false, durationMs: 5100 });
    expect(stage(5100)).toMatchObject({ done: true, durationMs: 5100 });
    expect(roundRevealBeat(3100, 8, false, "simultaneous", 1, true).done).toBe(true);
  });

  it("skips the trajectory beat for shots without a comparison and keeps the configured globe hold", () => {
    const total = roundGlobeTotalMs(8, true, "sequential", 10);
    const stage = (elapsed: number) => roundRevealBeat(elapsed, 8, true, "sequential", 10, false);
    expect(stage(total - 1701).step).toBe(0);
    expect([total - 1700, total - 850, total].map((time) => stage(time).step)).toEqual([1, 3, 4]);
    expect(stage(total + 1350)).toMatchObject({ done: true, durationMs: total + 1350 });
  });
});
