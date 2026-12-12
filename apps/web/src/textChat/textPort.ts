/** Route chat between the active RTChat connection and its UI without storing a transcript. */
import {
  chatCooldownMs,
  cleanChatText,
  maxChatLength,
  type ChatEntry,
  type ChatLine,
} from "./textWire";

import type { ChatReaction, ReceivedReaction } from "./reactionWire";

export const chatCapacity = 80;
const maxRetainedPhotos = 12;
type Send = (line: ChatLine | ChatReaction) => number;
type Receive = (entry: ChatEntry | ReceivedReaction) => void;
export type ChatOutcome = "sent" | "cooldown" | "empty" | "offline";

interface RoomChatPort {
  send?: Send | undefined;
  receive?: Receive | undefined;
}
const rooms = new Map<string, RoomChatPort>();

function attach<T extends "send" | "receive">(
  key: string,
  event: T,
  handler: NonNullable<RoomChatPort[T]>,
): () => void {
  const port = rooms.get(key) ?? {};
  port[event] = handler;
  rooms.set(key, port);
  return () => {
    if (port[event] !== handler) return;
    port[event] = undefined;
    if (!port.send && !port.receive) rooms.delete(key);
  };
}

export function bindChatTransport(code: string, id: string, send: Send): () => void {
  return attach(code + ":" + id, "send", send);
}

export function listenToRoomChat(code: string, id: string, receive: Receive): () => void {
  return attach(code + ":" + id, "receive", receive);
}

export function receiveRoomChat(
  code: string,
  id: string,
  entry: ChatEntry | ReceivedReaction,
): void {
  rooms.get(code + ":" + id)?.receive?.(entry);
}

export function sendRoomChat(code: string, id: string, line: ChatLine | ChatReaction): number {
  return rooms.get(code + ":" + id)?.send?.(line) ?? 0;
}

/** Bounded receiver state: one message per peer per window, no replay within retained history. */
export function acceptChatEntry(
  previous: readonly ChatEntry[],
  lastSeen: Map<string, number>,
  entry: ChatEntry,
  now: number,
): ChatEntry[] | undefined {
  const lane = entry.peer + (entry.photo ? ":photo" : ":text");
  if (now - (lastSeen.get(lane) ?? -Infinity) < chatCooldownMs) return;
  if (previous.some((line) => line.peer === entry.peer && line.id === entry.id)) return;
  lastSeen.delete(lane);
  lastSeen.set(lane, now);
  if (lastSeen.size > chatCapacity) {
    const oldest = lastSeen.keys().next().value;
    if (oldest) lastSeen.delete(oldest);
  }
  const next = [...previous.slice(1 - chatCapacity), entry];
  if (!entry.photo) return next;
  const photos = next.filter((message) => Boolean(message.photo));
  const oldest = photos[0];
  if (!oldest || photos.length <= maxRetainedPhotos) return next;
  return next.map((message) =>
    message === oldest
      ? { ...message, photo: undefined, text: message.text || "Earlier photo" }
      : message,
  );
}

export function chatDraft(raw: string): string {
  return cleanChatText(raw.slice(0, maxChatLength));
}
