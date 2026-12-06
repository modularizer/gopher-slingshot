/** Permission checklist shared by the landing, setup, and lobby screens. */
import { useState, useSyncExternalStore } from "react";
import { audioStatus, toggleMasterMute, unlockAudio } from "./audio/gameAudio";
import { subscribeAudioStatus } from "./audio/audioStatusEvents";
import {
  deviceHelp,
  deviceLabels,
  type DeviceRows,
  type DeviceStatus,
} from "./deviceChecklistRows";
import { mobileCameraDevice } from "./lobbyDevicePolicy";
import { motionAccess } from "./controls";
import { usePermissionStatus, type Status } from "./permissionStatus";
import "./deviceChecklist.css";

function browserStatus(state: Status): DeviceStatus {
  if (state === "granted") return { label: "Allowed", ready: true };
  if (state === "denied") return { label: "Blocked" };
  return { label: "Check in room" };
}

export function LandingDeviceChecklist(): React.JSX.Element {
  const mobile = mobileCameraDevice(navigator.userAgent, navigator.maxTouchPoints);
  const phone = mobile && motionAccess() === "ready";
  const location = usePermissionStatus("geolocation", true);
  const camera = usePermissionStatus("camera", phone);
  const motion = usePermissionStatus("gyroscope", phone);
  return (
    <DeviceChecklist
      rows={{
        motion: phone ? browserStatus(motion) : { label: "Manual aim" },
        location: browserStatus(location),
        camera: phone ? browserStatus(camera) : { label: "Not needed" },
      }}
      // A course hasn't been chosen. Never open device prompts from this preview.
      compact={location === "granted" && (!phone || motion === "granted")}
      note="Your course determines which permissions you’ll need."
    />
  );
}

function useSound(): DeviceStatus {
  const sound = useSyncExternalStore(subscribeAudioStatus, audioStatus);
  return {
    label: sound,
    ready: sound === "Ready",
    action:
      sound === "Muted"
        ? { label: "Unmute", run: toggleMasterMute }
        : sound === "Tap to enable"
          ? { label: "Enable sound", run: unlockAudio }
          : undefined,
  };
}

export function DeviceChecklist({
  rows,
  compact,
  note,
  locationNote,
  motionNote,
}: {
  rows: DeviceRows;
  compact: boolean;
  note?: string;
  locationNote?: string;
  motionNote?: string;
}): React.JSX.Element {
  const [override, setOverride] = useState<boolean>();
  const open = override ?? !compact;
  const sound = useSound();
  const devices = { sound, ...rows };
  const messages = {
    sound: undefined,
    motion: motionNote,
    location: locationNote,
    camera: undefined,
  };
  return (
    <section
      className="device-checklist"
      data-compact={compact && !open}
      aria-label="Device permissions"
    >
      <button
        type="button"
        className="secondary device-checklist-toggle"
        aria-label={open ? "Hide device setup" : "Show device setup"}
        aria-expanded={open}
        onClick={() => {
          setOverride(!open);
        }}
        title="Device setup"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M9 5H5v15h14V5h-4m-6-1h6v4H9zM8 14l2 2 5-5"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {(open || !compact) && <span>Device setup</span>}
      </button>
      {open && (
        <>
          {note && <p className="device-setup-note">{note}</p>}
          <ul>
            {(Object.keys(devices) as (keyof typeof devices)[]).map((id) => (
              <li key={id}>
                <div className="device-setup-row">
                  <strong>{deviceLabels[id]}</strong>
                  <span className="device-setup-state" data-ready={devices[id].ready} role="status">
                    {devices[id].ready && <span aria-hidden="true">✓ </span>}
                    {devices[id].label}
                  </span>
                  {devices[id].action && (
                    <button type="button" className="secondary" onClick={devices[id].action.run}>
                      {devices[id].action.label}
                    </button>
                  )}
                </div>
                <details>
                  <summary aria-label={`Why ${deviceLabels[id]}?`}>Why?</summary>
                  <p>{deviceHelp[id]}</p>
                </details>
                {messages[id] && (
                  <p className="device-setup-note" role="status">
                    {messages[id]}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
