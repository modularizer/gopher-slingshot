/** VoiceTray game code and checks. */
import { specialCharacter } from "../gopher/specialCharacters";
/** Compact audio-only room controls; opening the tray never joins or enables the mic. */
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ObserverPortrait } from "../gopher/ObserverPortrait";
import { costumes } from "../gopher/costumes";
import { effectiveCostume } from "../roomCostumes";
import type { RoomPlayer } from "../room";
import "./voiceTray.css";

export interface VoiceTrayProps {
  players: readonly RoomPlayer[];
  selfId: string;
  enabled: boolean;
  mic: "muted" | "requesting" | "live";
  speaking: ReadonlySet<string>;
  joined: ReadonlySet<string>;
  silenced: ReadonlySet<string>;
  error?: string | undefined;
  quietShots?: boolean;
  quiet?: boolean;
  onQuietShots?: () => void;
  callActive?: boolean;
  canSpeak?: boolean;
  inviteFrom?: string | undefined;
  onInvite?: () => void;
  onDismissInvite?: () => void;
  onJoinUnmuted?: () => void;
  onJoin: () => void;
  onLeave: () => void;
  onMic: () => void;
  onPeer: (id: string) => void;
}

type IconName = "voice" | "close" | "mic" | "micOff" | "muted" | "join" | "leave" | "quiet";

const paths: Record<IconName, string> = {
  quiet: "M3 6h18M7 12h10m-7 6h4M3 3l18 18",
  join: "M4 13v-2a8 8 0 0 1 16 0v1M4 13h3v6H6a2 2 0 0 1-2-2v-4Zm13 0v8m-4-4h8",
  leave: "M21 16v-3a18 18 0 0 0-18 0v3l4 1 2-3h6l2 3 4-1Z",
  voice: "M4 13v-2a8 8 0 0 1 16 0v2M4 13h3v6H6a2 2 0 0 1-2-2v-4Zm16 0h-3v6h1a2 2 0 0 0 2-2v-4Z",
  close: "m6 6 12 12M18 6 6 18",
  mic: "M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0V6ZM6 10v1a6 6 0 0 0 12 0v-1m-6 7v4m-3 0h6",
  micOff:
    "M9 9v2a3 3 0 0 0 4 3m2-4V6a3 3 0 0 0-5.7-1.3M6 10v1a6 6 0 0 0 10 4.4M18 11v-1m-6 7v4m-3 0h6M3 3l18 18",
  muted: "M4 10h4l4-4v12l-4-4H4v-4Zm12 0 4 4m0-4-4 4",
};

function Icon({ name }: { name: IconName }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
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

function Wave(): React.JSX.Element {
  return (
    <span className="gopher-voice-wave" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

function playerVoiceLabel(label: string, joined: boolean, muted: boolean, self: boolean): string {
  if (!joined) return `${label} is not in voice chat`;
  if (self) return muted ? "Unmute mic" : "Mute mic";
  return `${muted ? "Unmute" : "Mute"} ${label}`;
}

function PlayerAvatar({
  player,
  props,
  status,
  talking,
}: {
  player: RoomPlayer;
  props: VoiceTrayProps;
  status: IconName | undefined;
  talking: boolean;
}): React.JSX.Element {
  const costumeId = player.costumeId ?? effectiveCostume(player, props.players);
  const portrait = costumes.findIndex(({ id }) => id === costumeId);
  const special = specialCharacter(costumeId);
  return (
    <span className="gopher-voice-avatar">
      {player.spectator ? (
        <ObserverPortrait />
      ) : portrait >= 0 ? (
        <span className="gopher-voice-portrait" aria-hidden="true">
          <img
            src={
              import.meta.env.BASE_URL +
              (special ? "characters/" + special.id + ".webp" : "characters/room-portraits.webp")
            }
            className={special ? "special-gopher-portrait" : undefined}
            alt=""
            width={560}
            height={448}
            style={
              special
                ? undefined
                : {
                    left: `${((portrait % 5) * -100).toString()}%`,
                    top: `${(Math.floor(portrait / 5) * -100).toString()}%`,
                  }
            }
          />
        </span>
      ) : (
        <span aria-hidden="true">{player.name.trim().charAt(0).toUpperCase() || "?"}</span>
      )}
      {status && (
        <span className="gopher-voice-avatar-status">
          <Icon name={status} />
        </span>
      )}
      {talking && <Wave />}
    </span>
  );
}

function PlayerButton({
  player,
  props,
}: {
  player: RoomPlayer;
  props: VoiceTrayProps;
}): React.JSX.Element {
  const self = player.id === props.selfId;
  const joined = self ? props.enabled : props.joined.has(player.id);
  const muted = self ? selfMuted(props) : props.silenced.has(player.id);
  const talking = joined && !muted && props.speaking.has(player.id);
  const label = self ? "You" : player.name;
  const status = avatarStatus(self, joined, muted);
  const name = playerVoiceLabel(label, joined, muted, self);
  const quiet = self && props.quiet;
  return (
    <li>
      <button
        type="button"
        className="gopher-voice-person"
        data-joined={joined}
        data-speaking={talking}
        data-self={self}
        aria-label={name}
        title={voiceAvatarTitle(self, quiet, props.canSpeak, name)}
        data-quiet={quiet}
        aria-pressed={joined ? muted : undefined}
        aria-busy={self && props.mic === "requesting"}
        disabled={personUnavailable(self, joined, props)}
        onClick={() => {
          if (self) props.onMic();
          else props.onPeer(player.id);
        }}
      >
        <PlayerAvatar player={player} props={props} status={status} talking={talking} />
      </button>
    </li>
  );
}

function selfMuted(props: VoiceTrayProps): boolean {
  return props.quiet === true || props.mic !== "live";
}

function voiceAvatarTitle(
  self: boolean,
  quiet: boolean | undefined,
  canSpeak: boolean | undefined,
  label: string,
): string {
  if (self && canSpeak === false) return "No microphone detected";
  return quiet ? "Mic paused during the shot" : label;
}

function personUnavailable(self: boolean, joined: boolean, props: VoiceTrayProps): boolean {
  return (
    !joined ||
    (self && (props.mic === "requesting" || props.quiet === true || props.canSpeak === false))
  );
}

function avatarStatus(self: boolean, joined: boolean, muted: boolean): IconName | undefined {
  if (!joined) return undefined;
  if (self) return muted ? "micOff" : "mic";
  return muted ? "muted" : undefined;
}

function callIndicator(props: VoiceTrayProps): boolean {
  return props.callActive === true || (props.enabled && props.speaking.size > 0);
}

export function VoiceTray(props: VoiceTrayProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const showWave = !open && callIndicator(props);
  return (
    <aside
      className="gopher-voice"
      aria-label="Room voice chat"
      onKeyDown={(event) => {
        if (!open || event.key !== "Escape") return;
        event.stopPropagation();
        setOpen(false);
        toggle.current?.focus();
      }}
    >
      {!props.enabled && props.inviteFrom && <VoiceInvite {...props} />}
      <section id={id} className="gopher-voice-panel" aria-label="Voice controls" hidden={!open}>
        <VoiceMembership {...props} />
        {props.enabled && props.onQuietShots && (
          <button
            type="button"
            className="gopher-voice-quiet"
            aria-label="Quiet shots"
            aria-pressed={props.quietShots === true}
            title="Quiet shots"
            onClick={props.onQuietShots}
          >
            <Icon name="quiet" />
          </button>
        )}
        <VoiceRoster {...props} />
        {props.error && (
          <p role="alert" className="gopher-voice-error">
            {props.error}
          </p>
        )}
      </section>
      <button
        ref={toggle}
        type="button"
        className="gopher-voice-toggle"
        aria-label={open ? "Collapse voice chat" : "Open voice chat"}
        aria-expanded={open}
        aria-controls={id}
        data-enabled={props.enabled}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Icon name={open ? "close" : "voice"} />
        {showWave && <Wave />}
      </button>
    </aside>
  );
}

function useRosterSlots(): [React.RefObject<HTMLUListElement | null>, number] {
  const ref = useRef<HTMLUListElement>(null);
  const [slots, setSlots] = useState(2);
  useLayoutEffect(() => {
    const roster = ref.current;
    if (!roster) return;
    const measure = (): void => {
      const slotWidth = Number.parseInt(
        getComputedStyle(roster).getPropertyValue("--voice-slot"),
        10,
      );
      // Each slot has a 1px gap and there's 2px padding on each side.
      setSlots(Math.max(1, Math.floor((roster.clientWidth - 3) / (slotWidth + 1))));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(roster);
    measure();
    return () => {
      observer.disconnect();
    };
  }, []);
  return [ref, slots];
}

function visibleRoster(
  players: readonly RoomPlayer[],
  selfId: string,
  slots: number,
  page: number,
) {
  const overflow = players.length > slots;
  if (!overflow) return { players, hidden: 0, pages: 1 };
  const self = players.find((player) => player.id === selfId);
  const peers = players.filter((player) => player.id !== selfId);
  const peerSlots = Math.max(0, slots - 1 - Number(Boolean(self)));
  const pages = peerSlots ? Math.ceil(peers.length / peerSlots) : 1;
  const first = (page % pages) * peerSlots;
  const shown = [...(self ? [self] : []), ...peers.slice(first, first + peerSlots)];
  return { players: shown, hidden: players.length - shown.length, pages };
}

function VoiceRoster(props: VoiceTrayProps): React.JSX.Element {
  const [ref, slots] = useRosterSlots();
  const [page, setPage] = useState(0);
  const roster = visibleRoster(props.players, props.selfId, slots, page);
  const label = `${String(roster.hidden)} more players`;
  return (
    <ul
      ref={ref}
      className="gopher-voice-roster"
      aria-label="Players"
      style={{ "--voice-roster-count": props.players.length } as CSSProperties}
    >
      {roster.players.map((player) => (
        <PlayerButton key={player.id} player={player} props={props} />
      ))}
      {roster.hidden > 0 && slots > 1 && (
        <li className="gopher-voice-overflow">
          <button
            type="button"
            aria-label={roster.pages > 1 ? `Show next players (${label})` : label}
            title={label}
            disabled={roster.pages <= 1}
            onClick={() => {
              setPage((current) => (current + 1) % roster.pages);
            }}
          >
            <span aria-hidden="true">…</span>
          </button>
        </li>
      )}
    </ul>
  );
}

function VoiceMembership({
  enabled,
  onJoin,
  onLeave,
  callActive,
  onInvite,
}: VoiceTrayProps): React.JSX.Element {
  const label = enabled
    ? "Leave voice chat"
    : callActive || !onInvite
      ? "Join voice"
      : "Start voice call";
  return (
    <button
      type="button"
      className="gopher-voice-membership"
      data-joined={enabled}
      aria-label={label}
      title={label}
      onClick={enabled ? onLeave : (onInvite ?? onJoin)}
    >
      <Icon name={enabled ? "leave" : "join"} />
    </button>
  );
}

export function VoiceInvite({
  inviteFrom,
  onJoin,
  onJoinUnmuted,
  onDismissInvite,
  quiet,
  canSpeak,
}: VoiceTrayProps): React.JSX.Element {
  return (
    <section className="gopher-voice-invite" aria-label="Voice chat invitation">
      <p role="status">
        {inviteFrom === "Voice call"
          ? "Join voice chat?"
          : `${inviteFrom ?? "A player"} invited you to voice chat.`}
      </p>
      <div className="gopher-voice-invite-actions">
        <button
          type="button"
          title={canSpeak === false ? "No microphone detected" : undefined}
          disabled={quiet || canSpeak === false}
          onClick={onJoinUnmuted}
        >
          Join unmuted
        </button>
        <button type="button" onClick={onJoin}>
          Join muted
        </button>
        <button type="button" onClick={onDismissInvite}>
          Dismiss
        </button>
      </div>
    </section>
  );
}
