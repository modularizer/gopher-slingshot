/** Idle-only lobby placements leave meaningful quiet between tiny bits of comedy. */
import { describe, expect, it } from "vitest";
import { createLobbyCadence, lobbyQuietMs, nextLobbyGag } from "./lobbyCadence";

describe("idle lobby placement cadence", () => {
  it("waits roughly 40 seconds first and over a minute thereafter", () => {
    expect(lobbyQuietMs(false, 0.4)).toBe(37_600);
    expect(lobbyQuietMs(true, 0.4)).toBe(83_200);
  });
  it("does not show consecutive repeats", () => {
    expect(nextLobbyGag("rain-hat", 0.99)).toBe("sneakers");
    expect(nextLobbyGag("sneakers", 0.99)).toBe("rain-hat");
  });
  it("mixes in two-actor gags only when a neighboring gopher is free", () => {
    expect(nextLobbyGag("sneakers", 0.99, true)).toBe("snow");
    expect(nextLobbyGag("snow", 0.99, true)).toBe("food");
    expect(nextLobbyGag(undefined, 0.99, false)).toBe("sneakers");
  });
  it("uses the normal repeat cooldown after a separate optional act plays", () => {
    const timer = createLobbyCadence(() => 0);
    timer.meet(0);
    timer.played();
    timer.quiet(60_000);
    expect(timer.wait(60_000)).toBe(68_000);
    expect(timer.claim(127_999)).toBeUndefined();
  });
  it("arms on actual lobby readiness and starts over when interacted with", () => {
    const timer = createLobbyCadence(() => 0);
    expect(timer.claim(10_000)).toBeUndefined();
    timer.meet(15_000);
    expect(timer.wait(16_000)).toBe(31_000);
    timer.quiet(30_000);
    expect(timer.claim(61_999)).toBeUndefined();
    expect(timer.claim(62_000)).toBe("rain-hat");
    expect(timer.claim(129_999)).toBeUndefined();
    expect(timer.claim(130_000)).toBe("sneakers");
  });
});
