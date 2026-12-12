/** Validate roster membership and derive authors from the direct RTChat sender, not JSON. */
import { chatAuthor, type ChatAuthor } from "./chatAuthor";
import { bindChatTransport, receiveRoomChat } from "./textPort";
import { decodeChatReaction, encodeChatReaction, reactionPrefix } from "./reactionWire";
import { encodePhotoChunks, PendingChatPhotos, photoPrefix } from "./photoWire";
import { chatPeerId, chatPrefix, decodeChat, encodeChat, type ChatLine } from "./textWire";
import type { RoomState } from "../room";

interface Links {
  peers: () => readonly string[];
  send: (frame: string, peer: string) => boolean;
}

function joinedAuthor(
  room: RoomState | undefined,
  own: string,
  peer: string,
): ChatAuthor | undefined {
  if (!room?.players.some(({ id }) => id === own)) return;
  const player = room.players.find(({ id }) => id === peer);
  return player && chatAuthor(player, room);
}

export function attachTextChat(
  code: string,
  own: string,
  state: () => RoomState | undefined,
  links: Links,
) {
  let active = true;
  let timer: number | undefined;
  const photos = new PendingChatPhotos();
  const roster = (): Set<string> => new Set(state()?.players.map(({ id }) => id));
  function broadcast(frame: string, targets: readonly string[]): number {
    const ids = roster();
    if (!ids.has(own)) return 0;
    let sent = 0;
    for (const sender of targets) {
      const id = chatPeerId(sender);
      if (id && id !== own && ids.has(id) && links.send(frame, sender)) sent += 1;
    }
    return sent;
  }
  function sendPhoto(line: ChatLine): number {
    if (timer !== undefined) return 0;
    const [first, ...rest] = encodePhotoChunks(line);
    if (!first) return 0;
    const targets = links.peers();
    const sent = broadcast(first, targets);
    if (!sent) return 0;
    const pace = Math.max(65, sent * 10);
    const next = (): void => {
      timer = undefined;
      const frame = rest.shift();
      if (!frame || !active || !broadcast(frame, targets)) return;
      if (rest.length) timer = window.setTimeout(next, pace);
    };
    if (rest.length) timer = window.setTimeout(next, pace);
    return sent;
  }
  const close = bindChatTransport(code, own, (line) => {
    if ("reaction" in line) return broadcast(encodeChatReaction(line), links.peers());
    return line.photo ? sendPhoto(line) : broadcast(encodeChat(line), links.peers());
  });
  return {
    close: () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
      close();
    },
    receive(frame: unknown, sender: string): boolean {
      if (typeof frame !== "string") return false;
      const image = frame.startsWith(photoPrefix);
      if (!image && !frame.startsWith(chatPrefix) && !frame.startsWith(reactionPrefix))
        return false;
      if (active) receiveFrame(frame, sender, image);
      return true;
    },
  };

  function receiveFrame(frame: string, sender: string, image: boolean): void {
    const id = chatPeerId(sender);
    if (!id || id === own) return;
    const author = joinedAuthor(state(), own, id);
    if (!author) return;
    if (frame.startsWith(reactionPrefix)) {
      const reaction = decodeChatReaction(frame);
      if (reaction) receiveRoomChat(code, own, { ...reaction, peer: id });
      return;
    }
    const line = image ? photos.receive(id, frame, performance.now()) : decodeChat(frame);
    if (line) receiveRoomChat(code, own, { ...line, peer: id, author, atMs: Date.now() });
  }
}
