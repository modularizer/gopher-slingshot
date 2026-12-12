/** Fixed reaction choices; the direct room peer, not the frame, is the reactor. */
export const reactionPrefix = "GSR1:";
export const reactions = ["heart", "laugh", "acorn"] as const;
export type Reaction = (typeof reactions)[number];

export interface ChatReaction {
  authorId: string;
  messageId: string;
  reaction: Reaction | null;
}

export interface ReceivedReaction extends ChatReaction {
  peer: string;
}

function isReaction(value: unknown): value is Reaction | null {
  return value === "heart" || value === "laugh" || value === "acorn" || value === null;
}

function hasFields(
  value: unknown,
): value is { authorId: unknown; messageId: unknown; reaction: unknown } {
  return Boolean(
    value &&
    typeof value === "object" &&
    "authorId" in value &&
    "messageId" in value &&
    "reaction" in value,
  );
}

function readValue(value: unknown): ChatReaction | undefined {
  if (!hasFields(value)) return;
  const { authorId, messageId, reaction } = value;
  if (typeof authorId !== "string" || !/^[a-f0-9]{12}$/u.test(authorId)) return;
  if (typeof messageId !== "string" || !/^[a-f0-9]{24}$/u.test(messageId)) return;
  return isReaction(reaction) ? { authorId, messageId, reaction } : undefined;
}

export function encodeChatReaction(reaction: ChatReaction): string {
  return reactionPrefix + JSON.stringify(reaction);
}

export function decodeChatReaction(frame: string): ChatReaction | undefined {
  if (frame.length > 220 || !frame.startsWith(reactionPrefix)) return;
  try {
    return readValue(JSON.parse(frame.slice(reactionPrefix.length)));
  } catch {
    return undefined;
  }
}
