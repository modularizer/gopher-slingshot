/** Floating round-standings Gag-o-Gram composer and in-replay sender credit. */
import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import type { RoomPlayer, RoomState } from "./room";
import { RecipientChoices, SabotageAvatar } from "./GagOGramRecipients";
import {
  availableSabotageItems,
  canOfferGags,
  isGift,
  hasSabotageTarget,
  sabotageName,
  sabotageTargets,
  sentSabotage,
  type SabotageCommand,
  type SabotageDelivery,
  type SabotageKind,
} from "./roomSabotage";
import { RoomPackUi } from "./creatorPacks/RoomPackControls";
import { sendGagChoice, useGagChoices, type GagChoice } from "./creatorPacks/customGagChoices";
import { ItemIcon } from "./GagOGramIcon";
import { useRoundPrank } from "./useRoundPrank";
import "./roomSabotage.css";

function ParcelIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 36 36" className="gag-o-gram-parcel">
      <path
        d="M14 12c-9-2-9-7-5-7 3 0 5 3 7 7m0 0c1-8 7-9 8-6 1 3-4 5-8 6"
        fill="none"
        stroke="#ffd58f"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path d="M5 15h23v15H5Z" fill="#b85f35" stroke="#f6bf70" strokeWidth="1.3" />
      <path d="M4 12h25v6H4Z" fill="#e59548" />
      <path d="M14 12h5v18h-5Z" fill="#ffd58f" />
      <path
        d="M26 9c0-4 2-6 3-6 1 0 3 2 3 6 4 0 4 3 4 3 0 2-2 3-4 3-3 0-6-2-6-6Z"
        fill="#c9e798"
        stroke="#1d412d"
        strokeWidth=".9"
      />
      <path
        d="m28.5 9 1-.8m2 .7.8.8m-4 1.6c1.1 1.6 3.1 1.9 4.6.5"
        fill="none"
        stroke="#25432e"
        strokeWidth=".9"
        strokeLinecap="round"
      />
    </svg>
  );
}

const itemDescriptions: Record<SabotageKind, string> = {
  "beam-noodles": "Their aiming beam goes wobbly.",
  "wet-cement": "A very sticky slingshot.",
  "goose-inspector": "A goose makes a surprise inspection.",
  "coffee-gift": "A little in-flight coffee break.",
  "teddy-gift": "A plush passenger for their next shot.",
};

function ItemChoices({
  items,
  selected,
  onChoose,
}: {
  items: readonly SabotageKind[];
  selected: SabotageKind | undefined;
  onChoose: (kind: SabotageKind) => void;
}) {
  return (
    <div className="gag-o-gram-items" role="group" aria-label="Pick a prank or charm">
      {items.map((kind) => (
        <button
          type="button"
          key={kind}
          data-item={kind}
          data-charm={isGift(kind)}
          aria-pressed={selected === kind}
          onClick={() => {
            onChoose(kind);
          }}
        >
          <ItemIcon kind={kind} />
          <span>{sabotageName[kind]}</span>
        </button>
      ))}
    </div>
  );
}

function gagHint(choice?: GagChoice, item?: SabotageKind): string {
  return choice
    ? "Only this gag is attached."
    : item
      ? itemDescriptions[item]
      : "Pick a prank or charm.";
}
function canSendGag(
  choice: GagChoice | undefined,
  item: SabotageKind | undefined,
  target: RoomPlayer | undefined,
): boolean {
  return Boolean((item || choice) && target);
}

function GagOGramDialog({
  roster,
  sender,
  items,
  onClose,
  onSend,
}: {
  roster: RoomState;
  sender: string;
  items: readonly SabotageKind[];
  onClose: () => void;
  onSend: (item: SabotageKind, target: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [item, setItem] = useState<SabotageKind | undefined>(() =>
    items.length === 1 ? items[0] : undefined,
  );
  const [recipientId, setRecipientId] = useState<string>();
  const packUi = useContext(RoomPackUi);
  const choices = useGagChoices(!!packUi);
  const [choice, setChoice] = useState<GagChoice>();
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const { players, sabotage, round } = roster;
  const targets = useMemo(
    () => sabotageTargets({ players, round, ...(sabotage && { sabotage }) }, sender),
    [players, sabotage, round, sender],
  );
  const target = targets.find((player) => player.id === recipientId);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => {
      node?.close();
    };
  }, []);

  function close() {
    dialog.current?.close();
    onClose();
  }

  async function send(): Promise<void> {
    if (!target) return;
    if (choice && packUi && roster.matchId) {
      setSending(true);
      try {
        await sendGagChoice(packUi.bus, choice, target.id, {
          match: roster.matchId,
          round: roster.round + 1,
        });
        close();
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Couldn’t send this gag.");
        setSending(false);
      }
      return;
    }
    if (item) {
      close();
      onSend(item, target.id);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="gag-o-gram-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="gag-o-gram-content">
        <header>
          <ParcelIcon />
          <h2 id={titleId}>Gag-o-Gram</h2>
          <button type="button" className="gag-o-gram-close" aria-label="Close" onClick={close}>
            ×
          </button>
        </header>
        <ItemChoices
          items={items}
          selected={choice ? undefined : item}
          onChoose={(next) => {
            setChoice(undefined);
            setItem(next);
          }}
        />
        {choices.length > 0 && (
          <div className="gag-o-gram-custom" role="group" aria-label="Installed custom gags">
            {choices.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={choice?.key === c.key}
                onClick={() => {
                  setChoice(c);
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
        <p className="gag-o-gram-hint" aria-live="polite">
          {gagHint(choice, item)}
        </p>
        <p className="gag-o-gram-to" title={target?.name}>
          {target ? `To: ${target.name}` : "Send to"}
        </p>
        <RecipientChoices targets={targets} selected={recipientId} onChoose={setRecipientId} />
        {notice && <p role="status">{notice}</p>}
        <button
          type="button"
          className="gag-o-gram-send"
          disabled={sending || !canSendGag(choice, item, target)}
          onClick={() => {
            void send();
          }}
        >
          {sending ? "Preparing gag…" : "Send for next round"}
        </button>
      </div>
    </dialog>
  );
}

function Receipt({ sent, name }: { sent: SabotageDelivery; name: string }) {
  const text = `${sabotageName[sent.item]} sent to ${name}`;
  return (
    <div className="gag-o-gram" data-sent="true">
      <span className="gag-o-gram-trigger" title={text} aria-hidden="true">
        <ItemIcon kind={sent.item} />
        <span className="gag-o-gram-tick">✓</span>
      </span>
      <span role="status" className="visually-hidden">
        {text}
      </span>
    </div>
  );
}

function Composer({
  state,
  sender,
  items,
  onSend,
}: {
  state: RoomState;
  sender: string;
  items: readonly SabotageKind[];
  onSend: (item: SabotageKind, target: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="gag-o-gram">
      <button
        type="button"
        className="gag-o-gram-trigger"
        aria-label="Gag-o-Gram"
        title="Send a prank or charm"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      >
        <ParcelIcon />
      </button>
      {open && (
        <GagOGramDialog
          roster={state}
          sender={sender}
          items={items}
          onClose={() => {
            setOpen(false);
          }}
          onSend={onSend}
        />
      )}
    </div>
  );
}

/** Place one optional next-round delivery control on the existing podium tile. */
export function RoomSabotage({
  state,
  me,
  onSend,
}: {
  state: RoomState;
  me: RoomPlayer;
  onSend: (command: SabotageCommand) => void;
}): React.JSX.Element | null {
  if (!canOfferGags(state)) return null;
  const sent = sentSabotage(state, me.id);
  if (sent) {
    const recipient = state.players.find((player) => player.id === sent.target);
    return <Receipt sent={sent} name={recipient?.name ?? "your recipient"} />;
  }
  const match = state.matchId;
  const items = availableSabotageItems(state, me.id);
  if (!match || items.length === 0 || !hasSabotageTarget(state, me.id)) return null;
  return (
    <Composer
      key={match + ":" + state.round.toString()}
      state={state}
      sender={me.id}
      items={items}
      onSend={(item, target) => {
        onSend({ match, round: state.round, target, item });
      }}
    />
  );
}

function giftWords(kind: SabotageKind): string {
  if (kind === "coffee-gift") return "you a coffee";
  if (kind === "teddy-gift") return "you a teddy bear";
  return sabotageName[kind];
}

export function SabotageCredit({
  state,
  target,
}: {
  state: RoomState;
  target: string | undefined;
}): React.JSX.Element | null {
  const prank = useRoundPrank(state, target);
  if (!prank) return null;
  if (prank.source === "solo")
    return (
      <aside className="sabotage-credit sabotage-solo-credit" aria-label="Surprise gag">
        <ItemIcon kind={prank.item} />
        <strong>{sabotageName[prank.item]}</strong>
      </aside>
    );
  const { delivery } = prank;
  const name = state.players.find((p) => p.id === delivery.sender)?.name ?? delivery.senderName;
  return (
    <aside
      className="sabotage-credit"
      aria-label={isGift(prank.item) ? "Who sent your gift" : "Who sabotaged you"}
    >
      <SabotageAvatar name={name} costume={delivery.senderCostume} />
      <span>
        <strong>{name}</strong> sent <strong>{giftWords(prank.item)}</strong>
      </span>
      <ItemIcon kind={prank.item} />
    </aside>
  );
}
