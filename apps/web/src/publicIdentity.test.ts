/** A public room's game is part of its identity; an ordinary room's is not. */
import { describe, expect, it } from "vitest";
import { parsePublicRoom, plainRoomCode, publicRoomId } from "./publicLobby";

describe("public room identity", () => {
  const usa = { origins: "me", targets: "usa", rounds: 5 };
  const stadiums = { origins: "me", targets: "stadiums", rounds: 5 };

  it("makes the same public code in different games different rooms", () => {
    expect(publicRoomId("PUBLIC-2-4", usa)).not.toBe(publicRoomId("PUBLIC-2-4", stadiums));
    expect(publicRoomId("PUBLIC-2-4", usa)).toBe(publicRoomId("PUBLIC-2-4", usa));
  });

  it("is still a public room with the same limits, and shows the plain code", () => {
    const id = publicRoomId("PUBLIC-2-4", usa);
    expect(id).toMatch(/^PUBLIC-2-4-[0-9A-F]{8}$/);
    expect(parsePublicRoom(id)).toEqual({ min: 2, max: 4 });
    expect(plainRoomCode(id)).toBe("PUBLIC-2-4");
  });

  it("treats a missing round count as the default, so bare and explicit links meet", () => {
    expect(publicRoomId("PUBLIC-2-4", { origins: "me", targets: "usa" })).toBe(
      publicRoomId("PUBLIC-2-4", usa),
    );
  });

  it("leaves ordinary rooms alone whatever the game", () => {
    expect(publicRoomId("FRIDAY", usa)).toBe("FRIDAY");
    expect(publicRoomId("FRIDAY", stadiums)).toBe("FRIDAY");
  });
});
