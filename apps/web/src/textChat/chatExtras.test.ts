/** Validate finite photo and reaction messages without executing untrusted content. */
import { describe, expect, it } from "vitest";
import { applyReaction, chatEntryKey } from "./chatReactions";
import { photoHeader, verifiedChatPhoto } from "./chatPhoto";
import { encodePhotoChunks, PendingChatPhotos, readPhotoChunk } from "./photoWire";
import { decodeChatReaction, encodeChatReaction } from "./reactionWire";
import type { ChatEntry } from "./textWire";

const id = "42".repeat(12);
const peer = "111111111111";
const other = "222222222222";

function jpeg(width: number): string {
  // Small header fixture to isolate structural validation. The browser smoke uses a real PNG.
  const bytes = Uint8Array.of(
    255,
    216,
    255,
    192,
    0,
    11,
    8,
    0,
    32,
    width >> 8,
    width & 255,
    1,
    1,
    17,
    0,
  );
  return Buffer.concat([bytes, Buffer.alloc(12_000), Uint8Array.of(255, 217)]).toString("base64");
}

describe("chat photos and reactions", () => {
  it("checks serialized data and refuses foreign raster formats and excessive dimensions", () => {
    expect(verifiedChatPhoto(jpeg(400))).toBe(photoHeader + jpeg(400));
    expect(verifiedChatPhoto(jpeg(641))).toBeUndefined();
    expect(verifiedChatPhoto("A".repeat(65_000))).toBeUndefined();
    expect(verifiedChatPhoto("iVBORw0KGgo=")).toBeUndefined();
    expect(verifiedChatPhoto("https://photo.example/p.jpg")).toBeUndefined();
  });

  it("only reconstructs a complete same-peer stream, preserving a short caption", () => {
    const photos = new PendingChatPhotos();
    const line = { id, text: "My gopher", photo: photoHeader + jpeg(400) };
    const chunks = encodePhotoChunks(line);
    const [first, second, last] = chunks;
    expect(chunks).toHaveLength(3);
    if (!first || !second || !last) throw new Error("Missing chunks");
    expect(readPhotoChunk(first)?.text).toBe(line.text);
    expect(photos.receive(peer, first, 0)).toBeUndefined();
    expect(photos.receive(other, second, 1)).toBeUndefined();
    expect(photos.receive(peer, last, 2)).toBeUndefined();
    expect(photos.receive(peer, second, 3)).toBeUndefined();
    expect(photos.receive(peer, last, 4)).toEqual(line);
    expect(photos.receive(peer, last, 5)).toBeUndefined();
    expect(photos.receive(peer, first, 6)).toBeUndefined();
    expect(photos.receive(peer, second, 20_000)).toBeUndefined();
  });

  it("only changes our reactions to recent messages and validates the choices", () => {
    const message: ChatEntry = {
      id,
      peer,
      text: "Hello",
      atMs: 0,
      author: { name: "Host", spectator: false },
    };
    const reaction = { authorId: peer, messageId: id, reaction: "acorn", peer: other } as const;
    expect(decodeChatReaction(encodeChatReaction(reaction))).toEqual({
      authorId: peer,
      messageId: id,
      reaction: "acorn",
    });
    expect(decodeChatReaction('GSR1:{"reaction":"<image>"}')).toBeUndefined();
    const before = new Map();
    expect(applyReaction([], before, reaction)).toBe(before);
    const after = applyReaction([message], before, reaction);
    expect(after.get(chatEntryKey(message))?.get(other)).toBe("acorn");
    expect(applyReaction([message], after, { ...reaction, reaction: null }).size).toBe(0);
  });
});
