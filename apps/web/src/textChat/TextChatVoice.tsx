/** Offer the existing opt-in room voice flow without leaving the text conversation. */
import { VoiceInvite, type VoiceTrayProps } from "../voice/VoiceTray";

const headphones =
  "M4 13v-2a8 8 0 0 1 16 0v2M4 13h3v6H6a2 2 0 0 1-2-2v-4Zm16 0h-3v6h1a2 2 0 0 0 2-2v-4Z";

export function TextChatVoiceButton({
  voice,
}: {
  voice: VoiceTrayProps;
}): React.JSX.Element | null {
  const { onInvite, callActive, enabled, inviteFrom } = voice;
  if (!onInvite && !callActive && !enabled && !inviteFrom) return null;
  const button = voiceAction(voice);
  const micMuted = enabled && voice.mic !== "live";
  return (
    <>
      <button
        type="button"
        className="gopher-text-close gopher-text-call"
        aria-label={button.label}
        title={button.label}
        data-in-call={enabled}
        disabled={button.disabled}
        onClick={button.click}
      >
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
          <path
            d={headphones}
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {micMuted && <path d="m5 4 14 16" stroke="currentColor" strokeWidth="1.75" />}
        </svg>
      </button>
      {enabled && (
        <button type="button" className="gopher-text-leave" onClick={voice.onLeave}>
          Leave call
        </button>
      )}
    </>
  );
}

function voiceAction(voice: VoiceTrayProps) {
  if (voice.enabled) {
    return {
      label: voice.mic === "live" ? "Mute microphone" : "Unmute microphone",
      disabled: voice.quiet === true || !voice.canSpeak,
      click: voice.onMic,
    };
  }
  const join = voice.callActive === true && !voice.inviteFrom;
  return {
    label: join ? "Join voice chat" : "Start voice call",
    disabled: Boolean(voice.inviteFrom),
    click: join ? voice.onJoin : voice.onInvite,
  };
}

export function TextChatVoiceInvite({
  voice,
}: {
  voice: VoiceTrayProps;
}): React.JSX.Element | null {
  if (voice.enabled || !voice.inviteFrom) return null;
  return (
    <div className="gopher-text-voice-invite">
      <VoiceInvite {...voice} />
    </div>
  );
}
