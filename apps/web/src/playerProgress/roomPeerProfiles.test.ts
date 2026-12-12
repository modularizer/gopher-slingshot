/** roomPeerProfiles game code and checks. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoom, joinRoom } from "../room";
import { RatingExchange } from "./ratingExchange";
import {
  decodeRoomPeerProfile,
  encodeRoomPeerProfile,
  roomPeerProfilePrefix,
} from "./roomPeerProfiles";
import { localShotKeyPrefix } from "./historyDb";
import { ratingCacheKey } from "./peerRatings";

const { profileWrite, summary } = vi.hoisted(() => ({
  profileWrite: vi.fn(),
  summary: vi.fn(),
}));
vi.mock("./roomRatings", () => ({
  rememberRoomPeerProfile: profileWrite,
  rememberRoomRating: vi.fn(),
  forgetRoomRatings: vi.fn(),
}));
vi.mock("./ratingSummary", () => ({ readRatingSummary: summary }));
vi.mock("../supplementalBudget", () => ({
  canRunSupplemental: () => true,
  onSupplementalBudget: () => () => undefined,
  supplementalIdle: (work: () => void) => {
    const id = setTimeout(work, 0);
    return () => {
      clearTimeout(id);
    };
  },
}));

const selfId = "aaaaaaaaaaaa";
const otherId = "bbbbbbbbbbbb";
const lobby = joinRoom(createRoom("PLAY", selfId, "Self"), otherId, "Other", false);
const valid = {
  rating: 745,
  shots: 25,
  categories: [["continent:Asia", 760, 20]] as const,
  achievements: ["quiz", "trail-pin"] as const,
};
let write: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.setSystemTime(1_800_000_000_000);
  write = vi.fn();
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("localStorage", { getItem: vi.fn(() => null), setItem: write });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("room-only peer profiles", () => {
  it("strips unknown identifiers, categories, and any shot-history-shaped payloads", () => {
    expect(
      decodeRoomPeerProfile(
        roomPeerProfilePrefix +
          JSON.stringify([
            745,
            25,
            [
              ["continent:Asia", 760, 20],
              ["continent:Asia", 999, 25],
              ["game:My home", 820, 20],
            ],
            ["quiz", { address: "unshared" }, "diary"],
          ]),
      ),
    ).toEqual({ ...valid, achievements: ["quiz"] });
    expect(
      decodeRoomPeerProfile(
        roomPeerProfilePrefix + JSON.stringify([745, 25, [], [], { history: [] }]),
      ),
    ).toBeUndefined();
  });

  it("does not invent a rating for earned badges without any shots", () => {
    expect(
      encodeRoomPeerProfile({ rating: null, shots: 0, categories: [], achievements: [] }),
    ).toBeUndefined();
    const zero = { rating: null, shots: 0, categories: [], achievements: ["radio"] as const };
    expect(decodeRoomPeerProfile(encodeRoomPeerProfile(zero) ?? "")).toEqual(zero);
  });

  it("accepts only a roster member's frame and never adds it to global or journal storage", async () => {
    const port = { request: vi.fn(), reply: vi.fn() };
    const exchange = new RatingExchange(selfId, () => lobby, port);
    const wire = encodeRoomPeerProfile(valid);
    expect(exchange.receive(wire, "GScccccccccccc")).toBe(true);
    expect(exchange.receive(wire, "GS" + selfId)).toBe(true);
    await vi.advanceTimersByTimeAsync(10);
    expect(profileWrite).not.toHaveBeenCalled();
    expect(exchange.receive(wire, "GS" + otherId)).toBe(true);
    await vi.advanceTimersByTimeAsync(10);
    expect(profileWrite).toHaveBeenCalledExactlyOnceWith(lobby.code, otherId, valid);
    expect(
      write.mock.calls.some(
        ([key]) =>
          typeof key === "string" && (key.startsWith(localShotKeyPrefix) || key === ratingCacheKey),
      ),
    ).toBe(false);
    exchange.close();
  });

  it("answers only the requesting room peer, sending verified public fields only", async () => {
    summary.mockResolvedValue({
      rating: 745,
      shots: 25,
      achievements: ["quiz", "trail-pin"],
      details: { categories: valid.categories },
      history: [{ location: "hidden" }],
    });
    const port = { request: vi.fn(), reply: vi.fn() };
    const exchange = new RatingExchange(selfId, () => lobby, port);
    exchange.receive("gopher-room-profile-request:1", "GS" + otherId);
    await vi.advanceTimersByTimeAsync(10);
    expect(port.reply).toHaveBeenCalledExactlyOnceWith(
      encodeRoomPeerProfile(valid),
      "GS" + otherId,
    );
    exchange.close();
  });
});
