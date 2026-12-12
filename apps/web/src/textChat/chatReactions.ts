/** Track one reaction per connected player and message, for retained chat only. */
import type { ChatEntry } from "./textWire";
import type { Reaction, ReceivedReaction } from "./reactionWire";

export type ReactionRoster = ReadonlyMap<string, Reaction>;
export type ReactionHistory = ReadonlyMap<string, ReactionRoster>;

export function chatEntryKey(entry: ChatEntry): string {
  return entry.peer + ":" + entry.id;
}

export function applyReaction(
  history: readonly ChatEntry[],
  previous: ReactionHistory,
  signal: ReceivedReaction,
): ReactionHistory {
  const key = signal.authorId + ":" + signal.messageId;
  if (!history.some((entry) => chatEntryKey(entry) === key)) return previous;
  const next = new Map(previous);
  const roster = new Map(next.get(key));
  if (signal.reaction === null) roster.delete(signal.peer);
  else if (roster.size < 32 || roster.has(signal.peer)) roster.set(signal.peer, signal.reaction);
  if (roster.size) next.set(key, roster);
  else next.delete(key);
  return trimChatReactions(history, next);
}

function trimChatReactions(
  history: readonly ChatEntry[],
  previous: ReactionHistory,
): ReactionHistory {
  if (previous.size <= history.length) return previous;
  const live = new Set(history.map(chatEntryKey));
  return new Map([...previous].filter(([key]) => live.has(key)));
}
