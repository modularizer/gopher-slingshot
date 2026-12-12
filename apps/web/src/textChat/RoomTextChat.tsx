/** An unobtrusive, keyboard-accessible tray for the current room's live messages. */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CostumePortrait } from "../RoomRoster";
import { costumes, standardCostumes } from "../gopher/costumes";
import { ObserverPortrait } from "../gopher/ObserverPortrait";
import { ChatReactionButtons } from "./ChatReactionButtons";
import { chatEntryKey, type ReactionRoster } from "./chatReactions";
import type { Reaction } from "./reactionWire";
import { AttachPhoto, PhotoPreview, usePhotoDraft } from "./ChatPhotoDraft";
import { ChatTimestamp, useChatTime } from "./ChatTimestamp";
import { chatAuthor } from "./chatAuthor";
import type { VoiceTrayProps } from "../voice/VoiceTray";
import { TextChatVoiceButton, TextChatVoiceInvite } from "./TextChatVoice";
import { useChatViewport } from "./useChatViewport";
import type { RoomState } from "../room";
import type { ChatOutcome } from "./textPort";
import { maxChatLength, type ChatEntry } from "./textWire";
import { useTextChat } from "./useTextChat";
import "./roomTextChat.css";

const notices: Record<ChatOutcome, string> = {
  sent: "",
  empty: "",
  cooldown: "Give it a moment before sending again.",
  offline: "No connected players. Your draft is still here.",
};
type IconName = "chat" | "close" | "send";

function Icon({ name }: { name: IconName }): React.JSX.Element {
  const paths = {
    chat: "M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.7-3.4a7.5 7.5 0 1 1 13.3-4.1ZM9 11.5h7",
    close: "m6 6 12 12M18 6 6 18",
    send: "m3 4 18 8-18 8 3.5-8L3 4Zm3.5 8H21",
  };
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
      <path
        d={paths[name]}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChatMessage({
  message,
  now,
  own,
  muted,
  toggleMute,
  reactions,
  selfId,
  onReaction,
}: {
  message: ChatEntry;
  now: number;
  own: boolean;
  muted: boolean;
  toggleMute: () => void;
  reactions: ReactionRoster | undefined;
  selfId: string;
  onReaction: (choice: Reaction | null) => void;
}): React.JSX.Element {
  const name = own ? "You" : message.author.name;
  const index = costumes.findIndex(({ id }) => id === message.author.costumeId);
  const outfit = costumes[index] ?? standardCostumes[0];
  return (
    <li className="gopher-text-line" data-own={own}>
      <span className="room-avatar gopher-text-avatar" aria-hidden="true">
        {message.author.spectator ? (
          <ObserverPortrait />
        ) : (
          <CostumePortrait outfit={outfit} index={Math.max(index, 0)} />
        )}
      </span>
      <div className="gopher-text-line-content">
        <div className="gopher-text-byline">
          <strong dir="auto">{name}</strong>
          <ChatTimestamp atMs={message.atMs} now={now} own={own} />
          {!own && (
            <button
              type="button"
              className="gopher-text-mute"
              aria-label={`${muted ? "Unmute" : "Mute"} ${name} in text chat`}
              onClick={toggleMute}
            >
              {muted ? "Unmute" : "Mute"}
            </button>
          )}
          {!muted && (
            <ChatReactionButtons
              roster={reactions}
              self={selfId}
              sender={name}
              choose={onReaction}
            />
          )}
        </div>
        <div className="gopher-text-bubble">
          <ChatBody message={message} muted={muted} />
        </div>
      </div>
    </li>
  );
}

function ChatBody({ message, muted }: { message: ChatEntry; muted: boolean }): React.JSX.Element {
  return (
    <>
      {message.photo && !muted && (
        <img className="gopher-text-shared-photo" src={message.photo} alt="Photo shared in chat" />
      )}
      {(message.text || muted) && <p dir="auto">{muted ? "Message hidden" : message.text}</p>}
    </>
  );
}

export function RoomTextChat({
  room,
  selfId,
  voice,
}: {
  room: RoomState;
  selfId: string;
  voice: VoiceTrayProps;
}): React.JSX.Element {
  const chat = useTextChat(room.code, selfId);
  const [openStage, setOpenStage] = useState<string>();
  const [draft, setDraft] = useState("");
  const photo = usePhotoDraft();
  const [notice, setNotice] = useState("");
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const log = useRef<HTMLUListElement>(null);
  const sticky = useRef(true);
  const stage = [room.matchId, room.round, room.phase].join(":");
  const { markOpen } = chat;
  const open = openStage === stage;
  useChatViewport(open, panel);
  const now = useChatTime(open);
  useEffect(() => {
    // Forget an open panel at transitions, even if a player later returns to the same phase.
    setOpenStage((previous) => (previous === stage ? previous : undefined));
  }, [stage]);
  useLayoutEffect(() => {
    markOpen(open);
  }, [markOpen, open]);
  useLayoutEffect(() => {
    if (open && sticky.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [chat.messages, open]);
  useLayoutEffect(() => {
    if (open) panel.current?.focus({ preventScroll: true });
  }, [open]);
  function close(): void {
    setOpenStage(undefined);
    trigger.current?.focus();
  }
  function submit(event: React.SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const author = chatAuthor(
      room.players.find(({ id }) => id === selfId),
      room,
    );
    const outcome = chat.send(draft, author, photo.photo);
    setNotice(notices[outcome]);
    if (outcome === "sent") {
      sticky.current = true;
      setDraft("");
      photo.clear();
    }
  }

  return (
    <aside className="gopher-text" aria-label="Room text chat">
      <button
        ref={trigger}
        type="button"
        className="gopher-text-toggle"
        aria-controls={id}
        tabIndex={open ? -1 : 0}
        aria-expanded={open}
        aria-label={open ? "Collapse text chat" : "Open text chat"}
        onClick={() => {
          sticky.current = true;
          setOpenStage(open ? undefined : stage);
        }}
      >
        <Icon name={open ? "close" : "chat"} />
        {!open && chat.unread > 0 && (
          <span
            className="gopher-text-unread"
            role="status"
            aria-label={`${String(chat.unread)} unread messages`}
          >
            {chat.unread === 99 ? "99+" : chat.unread}
          </span>
        )}
      </button>
      <section
        id={id}
        ref={panel}
        aria-label="Room chat"
        className="gopher-text-panel"
        tabIndex={-1}
        hidden={!open}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") close();
        }}
      >
        <header>
          <strong>Room chat</strong>
          <div className="gopher-text-header-actions">
            <TextChatVoiceButton voice={voice} />
            <button
              type="button"
              className="gopher-text-close"
              aria-label="Close room chat"
              onClick={close}
            >
              <Icon name="close" />
            </button>
          </div>
        </header>
        <TextChatVoiceInvite voice={voice} />
        <ul
          role="log"
          aria-label="Messages"
          ref={log}
          onScroll={(event) => {
            const list = event.currentTarget;
            sticky.current = list.scrollHeight - list.scrollTop - list.clientHeight < 32;
          }}
        >
          {chat.messages.length === 0 && <li className="gopher-text-empty">Say hi to the room.</li>}
          {open &&
            chat.messages.map((message) => (
              <ChatMessage
                key={chatEntryKey(message)}
                message={message}
                now={now}
                selfId={selfId}
                reactions={chat.reactions.get(chatEntryKey(message))}
                onReaction={(reaction) => {
                  chat.react({ reaction, authorId: message.peer, messageId: message.id });
                }}
                own={message.peer === selfId}
                muted={chat.muted.has(message.peer)}
                toggleMute={() => {
                  chat.toggleMute(message.peer);
                }}
              />
            ))}
        </ul>
        <ChatComposer
          draft={draft}
          photo={photo}
          notice={notice}
          onDraft={(text) => {
            setDraft(text);
            setNotice("");
          }}
          onSubmit={submit}
        />
      </section>
    </aside>
  );
}

function ChatComposer({
  draft,
  photo,
  notice,
  onDraft,
  onSubmit,
}: {
  draft: string;
  photo: ReturnType<typeof usePhotoDraft>;
  notice: string;
  onDraft: (draft: string) => void;
  onSubmit: (event: React.SyntheticEvent<HTMLFormElement>) => void;
}): React.JSX.Element {
  const status = photo.preparing ? "Preparing photo…" : photo.photoError || notice;
  return (
    <div className="gopher-text-composer">
      <PhotoPreview draft={photo} />
      <form onSubmit={onSubmit}>
        <AttachPhoto draft={photo} />
        <input
          aria-label="Message"
          placeholder="Write a message…"
          autoComplete="off"
          maxLength={maxChatLength}
          value={draft}
          onChange={(event) => {
            onDraft(event.target.value);
          }}
        />
        <button
          type="submit"
          aria-label="Send message"
          disabled={photo.preparing || !(draft.trim() || photo.photo)}
        >
          <Icon name="send" />
        </button>
      </form>
      {status && (
        <small className="gopher-text-notice" role="status">
          {status}
        </small>
      )}
    </div>
  );
}
