/** The endgame archive keeps every player's shots, separable per player, across a reconnect. */
import { submitRoom } from "./roomScoring";
import { afterEach, describe, expect, it, vi } from "vitest";
import { advanceRoom, createRoom, joinRoom, revealRoom, startRoom } from "./room";
import { createRoomShotArchive } from "./matchHistory";
import { rebuildArchivedShot } from "./matchReplay";

const host = "0123456789ab";
const guest = "abcdefabcdef";
const origin = Date.UTC(2026, 0, 1);
const launch = {
  launcherId: "planet",
  azimuthDeg: 80,
  elevationDeg: -25,
  power: 1,
};

afterEach(() => vi.unstubAllGlobals());

describe("personal globe round history", () => {
  it("retains different shot paths per player, plus the target of a skipped round", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });
    const lobby = joinRoom(createRoom("TEST", host, "Milo"), guest, "Hazel", false);
    const game = startRoom(lobby, 0, origin);
    const mine = createRoomShotArchive("TEST", host);
    const theirs = createRoomShotArchive("TEST", guest);
    const pending = submitRoom(game, host, launch, 0, origin + 500);
    mine.record(pending);
    expect(mine.shots()).toEqual([]);
    const first = submitRoom(pending, guest, { ...launch, azimuthDeg: 210 }, 0, origin + 900);
    mine.record(first);
    theirs.record(first);
    expect(mine.shots()[0]?.launch?.azimuthDeg).toBe(80);
    expect(theirs.shots()[0]?.launch?.azimuthDeg).toBe(210);

    const second = revealRoom(advanceRoom(first, origin + 1000));
    mine.record(second);
    const reopened = createRoomShotArchive("TEST", host);
    reopened.record(second);
    expect(reopened.shots()).toEqual(mine.shots());
    const [fired, skipped] = reopened.shots().map(rebuildArchivedShot);
    expect(fired?.trajectory?.length).toBeGreaterThan(2);
    expect(fired?.mode).toBe("tunnel");
    expect(skipped).toMatchObject({ round: 2, score: 0 });
    expect(skipped?.targetName).toBeTruthy();
    expect(skipped?.trajectory).toBeUndefined();

    reopened.record(startRoom({ ...lobby, revision: 600 }, 0, origin + 3000));
    expect(reopened.shots()).toEqual([]);
  });

  it("archives every player's shot at a reveal so any player can be browsed", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });
    const lobby = joinRoom(createRoom("TEST", host, "Milo"), guest, "Hazel", false);
    const game = startRoom(lobby, 0, origin);
    const mine = createRoomShotArchive("TEST", host);
    const first = submitRoom(
      submitRoom(game, host, launch, 0, origin + 500),
      guest,
      { ...launch, azimuthDeg: 210 },
      0,
      origin + 900,
    );
    mine.record(first);
    expect(mine.shots().map(({ playerId }) => playerId)).toEqual([host]);
    const everyone = mine.all();
    expect(everyone.map(({ playerId }) => playerId).sort()).toEqual([guest, host].sort());
    expect(everyone.find(({ playerId }) => playerId === guest)?.launch?.azimuthDeg).toBe(210);
    mine.record(first);
    expect(mine.all()).toHaveLength(2);
  });
  it("awards completed multiplayer once, even when the same shots were saved at reveal", () => {
    const browser = new Map<string, string>();
    const write = vi.fn((key: string, value: string) => {
      browser.set(key, value);
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => browser.get(key) ?? null,
      setItem: write,
    });
    const lobby = joinRoom(createRoom("TEST", host, "Milo"), guest, "Hazel", false);
    const game = startRoom({ ...lobby, rounds: 1 }, 0, origin);
    const finishedShot = submitRoom(
      submitRoom(game, host, launch, 0, origin + 500),
      guest,
      launch,
      0,
      origin + 700,
    );
    const archive = createRoomShotArchive("TEST", host, false);
    archive.record(finishedShot);
    expect(write).not.toHaveBeenCalled();
    const completed = advanceRoom(finishedShot, origin + 2000);
    expect(completed.phase).toBe("complete");
    archive.record(completed);
    archive.record(completed);
    expect(write).toHaveBeenCalledExactlyOnceWith("gopher-played-v1:multiplayer", "yes");
  });
});
