/** Compact room-wide controls that do not depend on screen size. */
import { ChoiceStrip } from "./ChoiceStrip";
import { lobbyPlayModes, type LobbyPlayMode } from "./lobbyPlayMode";

export function LobbyPlayModePicker({
  mode,
  onChange,
}: {
  mode: LobbyPlayMode;
  onChange: (mode: LobbyPlayMode) => void;
}): React.JSX.Element {
  return (
    <ChoiceStrip label="Play mode" value={mode} options={lobbyPlayModes} onChange={onChange} />
  );
}
