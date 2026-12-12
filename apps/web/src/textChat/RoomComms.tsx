/** One dock for room voice and text, without changing the voice join flow. */
import type { RoomState } from "../room";
import { MatchVoice } from "../voice/RoomVoice";
import { RoomTextChat } from "./RoomTextChat";

export function RoomComms({
  state,
  selfId,
  disabled,
}: {
  state: RoomState | null;
  selfId: string;
  disabled: boolean;
}): React.JSX.Element | null {
  if (disabled || !state?.players.some(({ id }) => id === selfId)) return null;
  if (state.players.length < 2) return null;
  return (
    <div className="gopher-comms">
      <MatchVoice state={state} selfId={selfId}>
        {(voice) => (
          <RoomTextChat
            key={state.code + ":" + selfId}
            room={state}
            selfId={selfId}
            voice={voice}
          />
        )}
      </MatchVoice>
    </div>
  );
}
