/** Device-local switches: multiplayer state is never changed on behalf of other players. */
import { useId, useState } from "react";
import { changeOfflinePlay, useOfflinePlay } from "./offlinePlay";
import "./offlinePlaySettings.css";

interface SwitchProps {
  label: string;
  checked: boolean;
  detail?: string;
  onChange: () => void;
}

function SettingSwitch({ label, checked, detail, onChange }: SwitchProps): React.JSX.Element {
  const description = useId();
  return (
    <div className="offline-setting">
      <button
        type="button"
        className="offline-setting-button"
        role="switch"
        aria-checked={checked}
        aria-describedby={detail ? description : undefined}
        onClick={onChange}
      >
        <span>{label}</span>
        <span className="offline-switch-track" aria-hidden="true" />
      </button>
      {detail && (
        <span className="offline-setting-detail" id={description}>
          {detail}
        </span>
      )}
    </div>
  );
}

// We keep the controls in view after switching the lobby without putting UI state in its link.
let reopenSettings = false;
export function openOfflineSettingsAfterSwitch(): void {
  reopenSettings = true;
}
export function takeOfflineSettingsReopen(): boolean {
  const value = reopenSettings;
  reopenSettings = false;
  return value;
}

export function OfflinePlaySettings({
  withOthers,
  onSwitch,
}: {
  withOthers: boolean;
  onSwitch: (offline: boolean) => void;
}): React.JSX.Element {
  const { offline, allowUpdates } = useOfflinePlay();
  const [confirm, setConfirm] = useState(false);
  function toggle(): void {
    if (!offline && withOthers) setConfirm(true);
    else onSwitch(!offline);
  }
  return (
    <div className="offline-play-settings">
      <SettingSwitch
        label="Offline only"
        checked={offline}
        onChange={toggle}
        detail="Play solo. Multiplayer, live maps and background sharing are off."
      />
      {offline && (
        <SettingSwitch
          label="Allow game updates"
          checked={allowUpdates}
          detail="Check for and download updates when connected."
          onChange={() => {
            changeOfflinePlay({ allowUpdates: !allowUpdates });
          }}
        />
      )}
      {confirm && !offline && (
        <div className="offline-switch-confirm">
          <p role="status">Leave this room and play a solo copy of its course?</p>
          <button
            className="secondary"
            type="button"
            onClick={() => {
              setConfirm(false);
            }}
          >
            Stay here
          </button>
          <button
            type="button"
            onClick={() => {
              onSwitch(true);
            }}
          >
            Go offline
          </button>
        </div>
      )}
    </div>
  );
}
