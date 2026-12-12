/** The local lobby badge and peer profile do not depend on network budget for display. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { appendShot, localShotKeyPrefix } from "./historyDb";
import { loadProgress } from "./progressSource";
import { readOwnRating } from "./ratingSummary";
import { displayedPeerRating } from "./roomRatings";

const point = { latitudeDeg: 0, longitudeDeg: 0, heightMeters: 0 };
const target = { ...point, longitudeDeg: 25 };
const shot = {
  at: 100,
  origin: { point },
  target: { id: "test", point: target },
  shot: { mode: "flight", azimuthDeg: 110, elevationDeg: 40 },
  raw: { landing: target, distanceMeters: 2382752, missMeters: 2780000 },
};

afterEach(() => vi.unstubAllGlobals());

describe("lobby ratings", () => {
  it("matches Shotbook with sharing disabled and invalidates the rating after a new shot", async () => {
    const journal = new Map<string, string>();
    vi.stubGlobal("Worker", undefined);
    vi.stubGlobal("indexedDB", undefined);
    vi.stubGlobal("localStorage", {
      get length() {
        return journal.size;
      },
      key: (index: number) => [...journal.keys()][index],
      getItem: (key: string) => journal.get(key),
    });
    expect(await readOwnRating()).toBeNull();

    const append = async (suffix: string, payload: string) => {
      const key = localShotKeyPrefix + suffix;
      journal.set(key, payload);
      await appendShot(key, payload);
    };
    await append("a", JSON.stringify(shot));
    const { rating, all } = await loadProgress();
    expect(rating).toBe(276);
    expect(await readOwnRating()).toEqual({ rating, shots: all.shots });

    await append(
      "b",
      JSON.stringify({ ...shot, at: 101, raw: { ...shot.raw, landing: null, missMeters: null } }),
    );
    expect(await readOwnRating()).toEqual({ rating: 138, shots: 2 });
  });

  it("shares the peer profile's number with the roster, including zero", () => {
    const profile = { rating: 0, shots: 1, categories: [], achievements: [] };
    expect(displayedPeerRating(new Map([["peer", profile]]), new Map(), "peer")).toEqual({
      rating: 0,
      shots: 1,
    });
    expect(displayedPeerRating(new Map([["peer", profile]]), new Map(), "missing")).toBeUndefined();
  });
});
