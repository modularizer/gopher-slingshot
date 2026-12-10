/** Idle-only lobby placements leave meaningful quiet between tiny bits of comedy. */
import { describe, expect, it } from "vitest";
import { createLobbyCadence, lobbyQuietMs, nextLobbyGag } from "./lobbyCadence";

describe("idle lobby placement cadence", () => {
  it("waits 12–20 idle seconds first and longer between later gags", () => {
    expect(lobbyQuietMs(false, 0.4)).toBe(15_200);
    expect(lobbyQuietMs(true, 0.4)).toBe(55_000);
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
    expect(timer.wait(60_000)).toBe(45_000);
    expect(timer.claim(104_999)).toBeUndefined();
  });
  it("arms on actual lobby readiness and starts over when interacted with", () => {
    const timer = createLobbyCadence(() => 0);
    expect(timer.claim(10_000)).toBeUndefined();
    timer.meet(15_000);
    expect(timer.wait(16_000)).toBe(11_000);
    timer.quiet(30_000);
    expect(timer.claim(41_999)).toBeUndefined();
    expect(timer.claim(42_000)).toBe("rain-hat");
    expect(timer.claim(86_999)).toBeUndefined();
    expect(timer.claim(87_000)).toBe("sneakers");
  });
});
