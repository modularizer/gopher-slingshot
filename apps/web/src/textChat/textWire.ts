/** Bounded, versioned plain-text frames on the existing RTChat data channel. */
import type { ChatAuthor } from "./chatAuthor";

export const maxChatLength = 240;
export const chatCooldownMs = 900;
export const chatPrefix = "GST1:";

export interface ChatLine {
  id: string;
  text: string;
  photo?: string | undefined;
}
export interface ChatEntry extends ChatLine {
  peer: string;
  author: ChatAuthor;
  atMs: number;
}

export function cleanChatText(raw: string): string {
  return raw.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ").trim();
}

export function encodeChat(line: ChatLine): string {
  return chatPrefix + JSON.stringify({ id: line.id, text: line.text });
}

function validateLine(value: unknown): ChatLine | undefined {
  if (!value || typeof value !== "object" || !("id" in value) || !("text" in value)) return;
  const { id, text } = value;
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/u.test(id)) return;
  if (typeof text !== "string" || text.length > maxChatLength) return;
  const cleaned = cleanChatText(text);
  return cleaned ? { id, text: cleaned } : undefined;
}

export function decodeChat(frame: string): ChatLine | undefined {
  if (frame.length > 1_600 || !frame.startsWith(chatPrefix)) return;
  try {
    return validateLine(JSON.parse(frame.slice(chatPrefix.length)));
  } catch {
    return undefined;
  }
}

export function chatPeerId(sender: string): string | undefined {
  return /^GS([a-f0-9]{12})(?:\([^)]*\))?$/u.exec(sender)?.[1];
}
