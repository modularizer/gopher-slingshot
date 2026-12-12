/** Shared course gates and built-in Gag-o-Grams require the affected player's consent. */
import { describe, expect, it } from "vitest";
import { createRoom, joinRoom, startRoom, type RoomState, type RoundScore } from "./room";
import { noteCourseReceipt, sealCourse, setCourseRequirement } from "./roomPackRequirement";
import { activeSabotage, applySabotage, offerGag, type SabotageCommand } from "./roomSabotage";
import { decodePackFrame } from "./creatorPacks/roomWire";

const host = "aaaaaaaaaaaa";
const guest = "bbbbbbbbbbbb";
const spectator = "cccccccccccc";
const hash = "5".repeat(64);
const stake = { hash, packId: "europe", courseId: "trivia", title: "European trivia" };
const players = () =>
  joinRoom(
    joinRoom(createRoom("CLAB", host, "Host"), guest, "Guest", false),
    spectator,
    "Viewer",
    true,
  );

const command: SabotageCommand = { match: "m111", target: guest, round: 0, item: "teddy-gift" };
const scored: RoundScore = {
  playerId: host,
  status: "landed",
  score: 100,
  rawScore: 100,
  missMeters: 30,
  launch: { launcherId: "toothpick", azimuthDeg: 0, elevationDeg: 30, power: 0.6 },
};
function standings(): RoomState {
  const s = players();
  return {
    ...s,
    phase: "reveal",
    round: 0,
    rounds: 2,
    matchId: command.match,
    gagConsent: true,
    gagOGramChoice: true,
    prankGifts: true,
    results: [scored],
    players: s.players.map((p) => ({ ...p, supportsSabotage: true, supportsGagConsent: true })),
  };
}

describe("room course pack consent", () => {
  it("blocks unaccepted and declined course packs, permits spectator and starts only after sealing", () => {
    const stock = players();
    expect(setCourseRequirement(stock, guest, stake)).toBe(stock);
    const locked = setCourseRequirement(stock, host, stake);
    expect(startRoom(locked, 7)).toBe(locked);
    expect(noteCourseReceipt(locked, spectator, { hash, accepted: true })).toBe(locked);
    expect(noteCourseReceipt(locked, guest, { hash: "0".repeat(64), accepted: true })).toBe(locked);
    const declined = noteCourseReceipt(locked, guest, { hash, accepted: false });
    expect(sealCourse(declined, host, hash)).toBe(declined);
    const accepted = noteCourseReceipt(declined, guest, { hash, accepted: true });
    expect(startRoom(accepted, 7)).toBe(accepted);
    const sealed = sealCourse(accepted, host, hash);
    expect(startRoom(sealed, 7).phase).toBe("aim");
  });
  it("requires approval again when a new player joins and regular games remain playable", () => {
    const locked = setCourseRequirement(players(), host, stake);
    const accepted = noteCourseReceipt(locked, guest, { hash, accepted: true });
    const sealed = sealCourse(accepted, host, hash);
    const newPlayer = joinRoom(sealed, "dddddddddddd", "New Guest", false);
    expect(startRoom(newPlayer, 7)).toBe(newPlayer);
    expect(startRoom(setCourseRequirement(newPlayer, host, null), 7).phase).toBe("aim");
  });
});

describe("gag consent", () => {
  it("arms an installed built-in only after its sender uses the current targeted flow", () => {
    const stock = standings();
    expect(applySabotage(stock, host, command)).toBe(stock);
    const armed = offerGag(stock, host, command);
    expect(activeSabotage(armed, guest, 1)?.sender).toBe(host);
    expect(activeSabotage(armed, guest, 0)).toBeUndefined();
    expect(activeSabotage(armed, spectator, 1)).toBeUndefined();
    expect(offerGag(armed, host, command)).toBe(armed);
  });
  it("ignores the previous automatic pack broadcast protocol", () => {
    expect(decodePackFrame('gopher-pack:1:{"t":"offer","packs":[]}')).toBeUndefined();
  });
});
