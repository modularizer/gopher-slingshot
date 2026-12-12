/** Keep a short, session-only chat stream and local mute state. */
import { applyReaction, type ReactionHistory } from "./chatReactions";
import type { ChatReaction } from "./reactionWire";
import { noteChatSent } from "../telemetry/commsTelemetry";
import type { ChatAuthor } from "./chatAuthor";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  acceptChatEntry,
  chatDraft,
  listenToRoomChat,
  sendRoomChat,
  type ChatOutcome,
} from "./textPort";
import { chatCooldownMs, type ChatEntry } from "./textWire";
import { voiceToken } from "../voice/voiceWire";

export function useTextChat(code: string, selfId: string) {
  const history = useRef<ChatEntry[]>([]);
  const lastSeen = useRef(new Map<string, number>());
  const lastSend = useRef(-Infinity);
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [reactions, setReactions] = useState<ReactionHistory>(new Map());
  const [muted, setMuted] = useState<ReadonlySet<string>>(new Set());
  const [unread, setUnread] = useState(0);
  const open = useRef(false);
  const mutedNow = useRef<ReadonlySet<string>>(muted);
  const append = useCallback((entry: ChatEntry, notify: boolean): void => {
    const next = acceptChatEntry(history.current, lastSeen.current, entry, performance.now());
    if (!next) return;
    history.current = next;
    setMessages(next);
    if (notify) setUnread((number) => Math.min(99, number + 1));
  }, []);
  useEffect(
    () =>
      listenToRoomChat(code, selfId, (entry) => {
        if ("reaction" in entry) {
          if (!mutedNow.current.has(entry.peer))
            setReactions((prior) => applyReaction(history.current, prior, entry));
        } else {
          append(entry, !open.current && !mutedNow.current.has(entry.peer));
        }
      }),
    [append, code, selfId],
  );
  const markOpen = useCallback((value: boolean) => {
    open.current = value;
    if (value) setUnread(0);
  }, []);
  function send(raw: string, author: ChatAuthor, photo?: string): ChatOutcome {
    const text = chatDraft(raw);
    if (!text && !photo) return "empty";
    const now = performance.now();
    if (now - lastSend.current < chatCooldownMs) return "cooldown";
    lastSend.current = now;
    const line = { id: voiceToken(), text, ...(photo && { photo }) };
    if (!sendRoomChat(code, selfId, line)) return "offline";
    append({ ...line, peer: selfId, author, atMs: Date.now() }, false);
    noteChatSent(Boolean(photo));
    return "sent";
  }
  function toggleMute(peer: string): void {
    const next = new Set(mutedNow.current);
    if (next.has(peer)) next.delete(peer);
    else {
      if (next.size >= 128) {
        const oldest = next.keys().next().value;
        if (oldest) next.delete(oldest);
      }
      next.add(peer);
    }
    mutedNow.current = next;
    setMuted(next);
  }
  function react(target: ChatReaction): void {
    if (!sendRoomChat(code, selfId, target)) return;
    setReactions((prior) => applyReaction(history.current, prior, { ...target, peer: selfId }));
  }
  return {
    messages,
    reactions,
    react,
    muted,
    unread,
    send,
    toggleMute,
    markOpen,
  };
}
