/** The same opt-in voice tray follows players and observers from the lobby into aiming. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RoomPlayer, RoomState } from "../room";
import { VoiceInvitations, type VoiceInviteSnapshot } from "./voiceInvitations";
import { inspectVoiceDevices, voiceDeviceApi } from "./voiceDevices";
import { roomVoicePort } from "./voicePort";
import { VoiceSession, type VoiceSnapshot } from "./voiceSession";
import { VoiceTray } from "./VoiceTray";

const empty = new Set<string>();
const off: VoiceSnapshot = { mic: "muted", joined: empty, silenced: empty, speaking: empty };
interface Props {
  code: string;
  selfId: string;
  players: readonly RoomPlayer[];
  shotInProgress: boolean;
}

export function voiceShotInProgress(state: RoomState, selfId: string): boolean {
  return (
    state.phase === "aim" || (state.phase === "reveal" && !state.replayGate?.ready.includes(selfId))
  );
}

export function MatchVoice({
  state,
  selfId,
  solo,
}: {
  state: RoomState | null;
  selfId: string;
  solo?: boolean | undefined;
}): React.JSX.Element | null {
  if (solo || !state || state.players.length < 2 || !state.players.some(({ id }) => id === selfId))
    return null;
  return (
    <RoomVoice
      code={state.code}
      selfId={selfId}
      players={state.players}
      shotInProgress={voiceShotInProgress(state, selfId)}
    />
  );
}

const quietKey = "gopher.voice.quiet-shots";
function readQuiet(): boolean {
  try {
    return localStorage.getItem(quietKey) === "yes";
  } catch {
    return false;
  }
}

export function RoomVoice(props: Props): React.JSX.Element {
  return <JoinedRoomVoice key={props.code + ":" + props.selfId} {...props} />;
}

function useCallInvites(code: string, selfId: string, players: readonly RoomPlayer[]) {
  const manager = useRef<VoiceInvitations | null>(null);
  const [call, setCall] = useState<VoiceInviteSnapshot>({
    active: false,
    canCall: false,
    canSpeak: false,
    canListen: false,
  });
  useEffect(() => {
    const next = new VoiceInvitations(roomVoicePort(code, selfId), selfId, (status) => {
      setCall((prior) =>
        prior.active === status.active &&
        prior.caller === status.caller &&
        prior.canCall === status.canCall &&
        prior.canSpeak === status.canSpeak &&
        prior.canListen === status.canListen
          ? prior
          : status,
      );
    });
    manager.current = next;
    function inspect(): void {
      void inspectVoiceDevices().then((value) => {
        if (manager.current === next) next.setDevices(value);
      });
    }
    inspect();
    const devices = voiceDeviceApi();
    devices?.addEventListener("devicechange", inspect);
    return () => {
      devices?.removeEventListener("devicechange", inspect);
      next.close();
      manager.current = null;
    };
  }, [code, selfId]);
  useEffect(() => {
    manager.current?.setRoster(players.map(({ id }) => id));
  }, [players]);
  return { manager, call };
}

function inviteName(caller: string | undefined, players: readonly RoomPlayer[], selfId: string) {
  if (!caller) return undefined;
  return caller === selfId
    ? "Voice call"
    : (players.find((player) => player.id === caller)?.name ?? "A room member");
}

function JoinedRoomVoice({
  code,
  selfId,
  players,
  shotInProgress,
}: Props): React.JSX.Element | null {
  const instance = useRef<VoiceSession | null>(null);
  const { manager, call } = useCallInvites(code, selfId, players);
  const [snapshot, setSnapshot] = useState<VoiceSnapshot | null>(null);
  const [error, setError] = useState<string>();
  const [quietShots, setQuietShots] = useState(readQuiet);
  const quiet = quietShots && shotInProgress;
  useLayoutEffect(() => {
    instance.current?.setQuiet(quiet);
  }, [quiet]);
  useEffect(() => {
    instance.current?.setRoster(players.map(({ id }) => id));
  }, [players]);
  useEffect(() => {
    function onLeavePage(): void {
      instance.current?.close();
      instance.current = null;
      manager.current?.setJoined(false);
      setSnapshot(null);
    }
    window.addEventListener("pagehide", onLeavePage);
    return () => {
      window.removeEventListener("pagehide", onLeavePage);
      instance.current?.close();
      instance.current = null;
    };
  }, [manager]);
  function join(mic: boolean): void {
    if (instance.current) return;
    try {
      if (typeof RTCPeerConnection === "undefined") throw new Error("No WebRTC");
      const session = new VoiceSession(roomVoicePort(code, selfId), selfId, setSnapshot);
      instance.current = session;
      session.setQuiet(quiet);
      session.setRoster(players.map(({ id }) => id));
      manager.current?.setJoined(true);
      if (mic && !quiet && call.canSpeak) void session.toggleMic();
      // An empty roster is also a successful, listen-only join.
      setSnapshot(
        (previous) =>
          previous ?? { mic: "muted", joined: new Set([selfId]), silenced: empty, speaking: empty },
      );
      setError(undefined);
    } catch {
      setError("Voice chat isn’t available in this browser.");
    }
  }
  function leave(): void {
    instance.current?.close();
    instance.current = null;
    manager.current?.setJoined(false);
    setSnapshot(null);
  }
  const visible = snapshot ?? off;
  if (!snapshot && !call.canCall && !call.caller) return null;
  return (
    <VoiceTray
      players={players}
      selfId={selfId}
      enabled={snapshot !== null}
      mic={visible.mic}
      joined={visible.joined}
      silenced={visible.silenced}
      speaking={visible.speaking}
      error={visible.error ?? error}
      quietShots={quietShots}
      quiet={quiet}
      onQuietShots={() => {
        const next = !quietShots;
        setQuietShots(next);
        try {
          localStorage.setItem(quietKey, next ? "yes" : "no");
        } catch {
          /* Applies for this visit. */
        }
      }}
      callActive={call.active}
      canSpeak={call.canSpeak}
      inviteFrom={inviteName(call.caller, players, selfId)}
      onInvite={() => {
        manager.current?.open();
      }}
      onDismissInvite={() => {
        manager.current?.dismiss();
      }}
      onJoin={() => {
        join(false);
      }}
      onJoinUnmuted={() => {
        join(true);
      }}
      onLeave={leave}
      onMic={() => {
        if (call.canSpeak) void instance.current?.toggleMic();
      }}
      onPeer={(id) => {
        instance.current?.togglePeer(id);
      }}
    />
  );
}
