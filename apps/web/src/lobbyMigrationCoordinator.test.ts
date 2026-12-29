/** Multi-party consent must never become forced navigation or repeated prompts. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoom, joinRoom } from "./room";
import { LobbyMigrationCoordinator } from "./lobbyMigrationCoordinator";
import { RoomMigrationChannel } from "./roomMigrationChannel";
import { migrationLifetimeMs, type MigrationFrame } from "./roomMigrationWire";
import { readRoute } from "./roomRouting";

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
  it("retains the source through the room chooser and shares exactly the newly allocated room", () => {
    const room = joinRoom(createRoom("OLDROOM", alex, "Alex"), bob, "Bob", false);
    const sent: MigrationFrame[] = [];
    const migration = new RoomMigrationChannel(
      alex,
      () => room,
      (frame) => {
        sent.push(frame);
      },
    );
    const coordinator = new LobbyMigrationCoordinator();
    const close = vi.fn();
    const commit = vi.fn<(address: string, freshCode?: string) => void>();
    const unregister = coordinator.register({
      migration,
      close,
      parkForMigration: vi.fn(),
      pageHidden: vi.fn(),
    });
    coordinator.navigate("/", commit);
    unregister();
    expect(close).not.toHaveBeenCalled();
    expect(commit).toHaveBeenCalledWith("/");
    coordinator.navigate("/cities/world?rounds=5&difficulty=easy", commit);
    expect(coordinator.current().proposal?.count).toBe(1);
    coordinator.answerProposal(true);
    const offer = sent[0];
    if (offer?.type !== "offer") throw new Error("No migration offer");
    const targetRoom = readRoute(new URL(offer.address, location.origin), "/", () => "UNEXPECTED");
    expect(targetRoom).toMatchObject({
      screen: "room",
      code: commit.mock.calls.at(-1)?.[1],
      fresh: false,
    });
  });
});
