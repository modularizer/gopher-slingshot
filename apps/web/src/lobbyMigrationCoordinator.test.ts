/** Multi-party consent must never become forced navigation or repeated prompts. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoom, joinRoom } from "./room";
import { LobbyMigrationCoordinator } from "./lobbyMigrationCoordinator";
import { RoomMigrationChannel } from "./roomMigrationChannel";
import { migrationLifetimeMs } from "./roomMigrationWire";

const alex = "aaaaaaaaaaaa";
const bob = "bbbbbbbbbbbb";
const cara = "cccccccccccc";
const target = "/cities/world/5/easy/TARGET";

describe("coordinated lobby migration", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    vi.stubGlobal("location", {
      origin: "https://game.example",
      href: "https://game.example/OLDROOM",
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("keeps declining players in place and adds only the accepting member to the flock", () => {
    let room = createRoom("OLDROOM", alex, "Alex");
    room = joinRoom(room, bob, "Bob", false);
    room = joinRoom(room, cara, "Cara", false);
    const coordinators = [alex, bob, cara].map(() => new LobbyMigrationCoordinator());
    const channels: RoomMigrationChannel[] = [];
    for (const id of [alex, bob, cara]) {
      channels.push(
        new RoomMigrationChannel(
          id,
          () => room,
          (frame) => {
            for (const channel of channels)
              if (channel.localId !== id) channel.receive(frame, "GS" + id);
          },
        ),
      );
    }
    const closes = channels.map(() => vi.fn());
    const commits = channels.map(() => vi.fn());
    coordinators.forEach((coordinator, i) => {
      const migration = channels[i];
      const close = closes[i];
      if (!migration || !close) throw new Error("Missing test peer");
      coordinator.register({ migration, close, parkForMigration: vi.fn(), pageHidden: vi.fn() });
    });
    const [a, b, c] = coordinators;
    const [an, bn, cn] = commits;
    if (!a || !b || !c || !an || !bn || !cn) throw new Error("Missing coordinators");
    a.navigate(target, an);
    expect(a.current().proposal?.count).toBe(2);
    expect(an).not.toHaveBeenCalled();
    a.answerProposal(true);
    expect(an).toHaveBeenCalledTimes(1);
    expect(b.current().incoming).toBeDefined();
    expect(c.current().incoming).toBeDefined();
    c.answerInvitation(false, cn);
    b.answerInvitation(true, bn);
    expect(bn).toHaveBeenCalledWith(target);
    expect(cn).not.toHaveBeenCalled();
    expect(a.current().flock?.accepted).toEqual([alex, bob]);
    expect(c.current().incoming).toBeUndefined();
    vi.advanceTimersByTime(migrationLifetimeMs + 8_001);
    expect(a.current().flock).toBeUndefined();
    expect(closes[0]).toHaveBeenCalledTimes(1);
    expect(closes[2]).not.toHaveBeenCalled();
  });
});
