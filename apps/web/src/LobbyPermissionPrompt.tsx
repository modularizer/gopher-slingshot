/** Show only the device permissions relevant to this room and its current setup step. */
import { useEffect, useId, useState } from "react";
import { useLobbyMusic } from "./audio/AudioUi";
import { SceneAudioToggle } from "./audio/SceneAudioToggle";
import type { DeviceKey, DeviceStatus } from "./deviceChecklistRows";
import { DiagnosticsAccess } from "./diagnostics/DiagnosticsAccess";
import { useGuideIsOpen } from "./onboarding/GuideEntry";
import type { Capability, PermissionIssue } from "./devicePermissionRecovery";
import { PermissionRecovery } from "./PermissionRecovery";
import { RoomNavigationLink } from "./roomNavigation";
import { DevicePermissionEntry } from "./DevicePermissionSettings";
import { LaunchPrivacyChoices } from "./LaunchPrivacySettings";
import type { useLobbyDevices } from "./useLobbyDevices";
import "./roomEntrance.css";

const setupArt = import.meta.env.BASE_URL + "guide/";
const SETUP_INTRO_MS = 5_000;
type LobbyDevices = ReturnType<typeof useLobbyDevices>;

const permissionCopy = {
  location: {
    name: "Location",
    purpose: "We use your location to judge shots from where you are. City spots don’t need it.",
    icon: "M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0ZM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  },
  motion: {
    name: "Motion",
    purpose: "Aim by moving your phone.",
    icon: "M9 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 15h.01M2 11l2-3 2 3m12-1 2 3 2-3",
  },
  camera: {
    name: "Camera",
    purpose: "Aim with the world around you.",
    icon: "M4 7h4l2-3h4l2 3h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm8 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  },
} satisfies Record<DeviceKey, { name: string; purpose: string; icon: string }>;

function SetupRow({
  id,
  row,
  actionable,
  onAction,
}: {
  id: DeviceKey;
  row: DeviceStatus;
  actionable: boolean;
  onAction: () => void;
}) {
  const copy = permissionCopy[id];
  const locationChoice = id === "location" && Boolean(row.action) && actionable;
  return (
    <li className={locationChoice ? "room-setup-row room-setup-location" : "room-setup-row"}>
      <span className="room-setup-icon" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={copy.icon} />
        </svg>
      </span>
      <div>
        <strong>{copy.name}</strong>
        <p>{copy.purpose}</p>
      </div>
      {locationChoice && <LaunchPrivacyChoices />}
      {row.action && actionable ? (
        <button
          type="button"
          onClick={() => {
            onAction();
            row.action?.run();
          }}
        >
          {row.action.label}
        </button>
      ) : (
        <span className="room-setup-state">{row.label}</span>
      )}
    </li>
  );
}

function setupCardState(devices: LobbyDevices, entrance: boolean) {
  const location = !devices.rows.location.ready && devices.rows.location.label !== "Not needed";
  const motion = !devices.motionReady;
  const camera = !entrance && Boolean(devices.rows.camera.action || devices.cameraHelp);
  const rows: [DeviceKey, boolean, boolean][] = [
    ["location", location, true],
    ["motion", motion, !location],
    ["camera", camera, devices.requiredReady],
  ];
  const capability: Capability = location ? "location" : motion ? "motion" : "camera";
  return {
    rows: rows.filter(([, visible]) => visible),
    capability,
    manualAim: capability === "motion" ? devices.useManualAim : undefined,
    issue: location ? devices.locationHelp : motion ? devices.motionHelp : devices.cameraHelp,
    message: location ? devices.status : devices.motionStatus,
  };
}

function SetupHelp({
  message,
  issue,
  capability,
  entrance,
  useManualAim,
}: {
  message: string;
  issue: PermissionIssue | undefined;
  capability: Capability;
  entrance: boolean;
  useManualAim?: (() => void) | undefined;
}) {
  return (
    <div className="room-setup-help">
      {issue && <PermissionRecovery capability={capability} issue={issue} />}
      {!issue && !message && <p>Still waiting? Check your device permissions in Diagnostics.</p>}
      <div className="room-setup-actions">
        {useManualAim && (
          <button type="button" className="secondary" onClick={useManualAim}>
            Aim manually
          </button>
        )}
        <DiagnosticsAccess />
        {entrance && (
          <RoomNavigationLink className="link-button secondary" href={import.meta.env.BASE_URL}>
            Back to room choices
          </RoomNavigationLink>
        )}
      </div>
    </div>
  );
}

function SetupHandoff({
  entrance,
  message,
  showHelp,
  issue,
  capability,
}: {
  entrance: boolean;
  message: string;
  showHelp: boolean;
  issue: PermissionIssue | undefined;
  capability: Capability;
}) {
  if (!entrance) return null;
  return (
    <>
      <p role="status">{message || "Getting ready to play…"}</p>
      {showHelp && <SetupHelp message="" issue={issue} capability={capability} entrance />}
    </>
  );
}

function PresetOriginAction({ choose }: { choose?: (() => void) | undefined }) {
  return choose ? (
    <button type="button" className="secondary" onClick={choose}>
      Use San Francisco instead
    </button>
  ) : null;
}

function DeviceSetupCard({
  devices,
  stuck = false,
  entrance = false,
  onAction = () => {},
}: {
  devices: LobbyDevices;
  stuck?: boolean;
  entrance?: boolean;
  onAction?: () => void;
}) {
  const title = useId();
  const { rows, issue, capability, message, manualAim } = setupCardState(devices, entrance);
  const showHelp = Boolean(
    stuck || devices.locationFailed || issue || /^(Allow motion|No motion reading)/.test(message),
  );
  if (!rows.length) {
    return (
      <SetupHandoff
        entrance={entrance}
        message={message}
        showHelp={showHelp}
        issue={issue}
        capability={capability}
      />
    );
  }
  return (
    <section className="room-setup-card" aria-labelledby={title}>
      <h2 id={title}>Device setup</h2>
      <ul>
        {rows.map(([id, , actionable]) => (
          <SetupRow
            key={id}
            id={id}
            row={devices.rows[id]}
            actionable={actionable}
            onAction={onAction}
          />
        ))}
      </ul>
      <PresetOriginAction choose={devices.usePresetOrigin} />
      {message && <p role="status">{message}</p>}
      {showHelp && (
        <>
          <SetupHelp
            message={message}
            issue={issue}
            capability={capability}
            entrance={entrance}
            useManualAim={manualAim}
          />
          <DevicePermissionEntry devices={devices.permissions} />
        </>
      )}
    </section>
  );
}

export function LobbyPermissionPrompt({ devices }: { devices: LobbyDevices }) {
  if (!devices.active) return null;
  return <DeviceSetupCard devices={devices} />;
}

function isWaitingForDevice(devices: LobbyDevices): boolean {
  return (
    devices.rows.location.label === "Checking…" ||
    (!devices.rows.location.action && !devices.rows.motion.action)
  );
}

function useSetupReveal(guideOpen: boolean) {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    setElapsed(false);
    if (guideOpen) return;
    const timer = window.setTimeout(() => {
      setElapsed(true);
    }, SETUP_INTRO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [guideOpen]);
  return elapsed;
}

function shouldOfferSetup(devices: LobbyDevices, waiting: boolean, started: boolean): boolean {
  if (devices.locationHelp || devices.motionStatus.startsWith("Allow motion") || waiting || started)
    return true;
  return Boolean(devices.rows.location.action || devices.rows.motion.action);
}

export function MobileSetupScreen({
  devices,
  options,
}: {
  devices: LobbyDevices;
  options?: React.ReactNode;
}) {
  const guideOpen = useGuideIsOpen();
  useLobbyMusic("home", !guideOpen);
  const [waiting, setWaiting] = useState(false);
  const [started, setStarted] = useState(false);
  const awaitingReadings = isWaitingForDevice(devices);
  useEffect(() => {
    setWaiting(false);
    if (guideOpen || !awaitingReadings) return;
    const timer = window.setTimeout(() => {
      setWaiting(true);
    }, 4_000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [guideOpen, awaitingReadings]);
  // Existing grants can enter the lobby immediately; only this screen’s controls wait.
  const elapsed = useSetupReveal(guideOpen);
  const offerSetup = shouldOfferSetup(devices, waiting, started);

  return (
    <main className="room-entrance">
      {!guideOpen && (
        <section className="room-setup" aria-label="Getting ready to play" data-intro={!elapsed}>
          <div className="room-setup-visual">
            <picture className="room-setup-art" aria-hidden="true">
              <source
                media="(prefers-reduced-motion: no-preference)"
                srcSet={setupArt + "jerry-cartwheel.webp"}
              />
              <img src={setupArt + "jerry-cartwheel-still.webp"} width={320} height={150} alt="" />
            </picture>
            {elapsed && <SceneAudioToggle />}
          </div>
          {elapsed && (
            <>
              {options}
              {offerSetup ? (
                <DeviceSetupCard
                  devices={devices}
                  stuck={waiting}
                  entrance
                  onAction={() => {
                    setStarted(true);
                  }}
                />
              ) : (
                <p role="status">{devices.status || "Getting ready to play…"}</p>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
