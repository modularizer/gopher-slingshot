/** Readiness follows completed setup and never adds a gate to public-room starts. */
import { describe, expect, it } from "vitest";
import { lobbyReadyUpdate } from "./lobbyReadiness";
import { coordinateOrigin } from "./launchOrigins";
import { eachModeId } from "./locations";
import { canStartLobby, shouldAutoLaunch } from "./publicLobby";
import { createRoom, joinRoom, readyRoom, shareRoomLocation, type RoomState } from "./room";
import { sharedLocationId } from "./roomEach";

const preset = "photo-times-square";
const gps = coordinateOrigin("gps", {
  latitudeDeg: 44.06341,
  longitudeDeg: -121.30997,
  heightMeters: 1148.6,
})?.id;
const lobby = (code = "GOPHER") =>
  joinRoom(createRoom(code, "host", "Host"), "guest", "Guest", false);
const guest = (state: RoomState) => state.players.find(({ id }) => id === "guest");
const host = (state: RoomState) => state.players.find(({ id }) => id === "host");

describe("automatic lobby readiness", () => {
  it("marks preset rounds ready without asking for a phone or GPS", () => {
    const state = { ...lobby(), allowPlayerOrigins: false };
    expect(lobbyReadyUpdate(state, guest(state), undefined, false)).toBe(true);
    expect(lobbyReadyUpdate(state, guest(state), undefined, true)).toBeUndefined();
    const ready = readyRoom(state, "guest", true);
    expect(lobbyReadyUpdate(ready, guest(ready), undefined, false)).toBeUndefined();
    expect(lobbyReadyUpdate(ready, guest(ready), undefined, true)).toBe(false);
  });

  it("waits for a usable selected or detected launch origin in a personal-location game", () => {
    const state = lobby();
    expect(lobbyReadyUpdate(state, guest(state), undefined, false)).toBeUndefined();
    expect(lobbyReadyUpdate(state, host(state), "not-a-place", false)).toBe(false);
    expect(lobbyReadyUpdate(state, guest(state), gps, true)).toBeUndefined();
    expect(lobbyReadyUpdate(state, guest(state), gps, false)).toBe(true);
    expect(lobbyReadyUpdate(state, guest(state), preset, false)).toBe(true);
  });

  it("waits for a share acknowledgement in each games and restores it on reconnect", () => {
    const state = { ...lobby(), modeId: eachModeId("nyc") };
    expect(lobbyReadyUpdate(state, guest(state), gps, false)).toBeUndefined();
    const shared = sharedLocationId(gps ?? "");
    expect(shared).toBeDefined();
    const located = shareRoomLocation(state, "guest", shared ?? "");
    expect(lobbyReadyUpdate(located, guest(located), gps, false)).toBe(true);
    expect(lobbyReadyUpdate(located, guest(located), undefined, false)).toBe(true);
    expect(lobbyReadyUpdate(located, guest(located), preset, false)).toBeUndefined();
    const ready = readyRoom(located, "guest", true);
    expect(lobbyReadyUpdate(ready, guest(ready), undefined, false)).toBeUndefined();
  });

  it("keeps a tutorial guest unready and drops the label without skipping device setup", () => {
    const state = lobby();
    const reading = readyRoom(state, "guest", true, true);
    expect(guest(reading)).toMatchObject({ ready: false, tutorial: true });
    expect(lobbyReadyUpdate(reading, guest(reading), undefined, true, true)).toBeUndefined();
    expect(lobbyReadyUpdate(reading, guest(reading), undefined, true, false)).toBe(false);
    const settingUp = readyRoom(reading, "guest", false);
    expect(guest(settingUp)).toMatchObject({ ready: false, tutorial: false });
  });

  it("a full public lobby waits for a tutorial guest before automatically starting", () => {
    const state = joinRoom(createRoom("PUBLIC-2-2", "host", "Host"), "guest", "Guest", false, true);
    expect(guest(state)).toMatchObject({ ready: false, tutorial: true });
    expect(shouldAutoLaunch(state)).toBe(false);
    expect(shouldAutoLaunch(readyRoom(state, "guest", true))).toBe(true);
  });

  it("only writes active lobby players and leaves public room start rules alone", () => {
    const state = { ...lobby("PUBLIC-2-2"), allowPlayerOrigins: false };
    const me = guest(state);
    expect(me).toBeDefined();
    expect(lobbyReadyUpdate(state, undefined, undefined, false)).toBeUndefined();
    expect(lobbyReadyUpdate({ ...state, phase: "aim" }, me, undefined, false)).toBeUndefined();
    if (me) {
      expect(lobbyReadyUpdate(state, { ...me, spectator: true }, undefined, false)).toBeUndefined();
      expect(lobbyReadyUpdate(state, { ...me, watchOnly: true }, undefined, false)).toBeUndefined();
    }
    expect(canStartLobby(state)).toBe(true);
    expect(shouldAutoLaunch(state)).toBe(true);
  });
});
