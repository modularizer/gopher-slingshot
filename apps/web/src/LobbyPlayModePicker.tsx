/** Launch origin is room-wide; aim controls belong to this player’s device. */
import { ChoiceStrip } from "./ChoiceStrip";
import { aimControlChoices, type AimControls } from "./lobbyAimControls";
import { lobbyPlayModes, type LobbyPlayMode } from "./lobbyPlayMode";
import "./lobbyPlayModePicker.css";

export function LobbyPlayModePicker({
  mode,
  onChange,
  aim,
  onAim,
  motionAvailable,
  aimOnly = false,
}: {
  mode: LobbyPlayMode;
  onChange?: (mode: LobbyPlayMode) => void;
  aim: AimControls;
  onAim: (aim: AimControls) => void;
  motionAvailable: boolean;
  aimOnly?: boolean;
}): React.JSX.Element | null {
  if (!onChange && !motionAvailable) return null;
  return (
    <div className="lobby-play-options" data-aim-only={aimOnly}>
      {onChange && (
        <ChoiceStrip
          label="Launch from"
          value={mode}
          options={lobbyPlayModes}
          onChange={onChange}
        />
      )}
      {motionAvailable && (
        <div className="lobby-aim-options">
          <ChoiceStrip label="Aim with" value={aim} options={aimControlChoices} onChange={onAim} />
        </div>
      )}
    </div>
  );
}
