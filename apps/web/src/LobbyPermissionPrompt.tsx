/** Show only the device permissions relevant to this room and its current setup step. */
import { useEffect, useId, useRef, useState } from "react";
import { entranceMusic } from "./audio/gameAudio";
import { SceneAudioToggle } from "./audio/SceneAudioToggle";
import type { DeviceKey, DeviceStatus } from "./deviceChecklistRows";
import { DiagnosticsAccess } from "./diagnostics/DiagnosticsAccess";
import { useGuideIsOpen } from "./onboarding/GuideEntry";
import { canCopyLocationRecoveryLink } from "./locationPermissionHelp";
import { RoomNavigationLink } from "./roomNavigation";
import type { useLobbyDevices } from "./useLobbyDevices";
import "./roomEntrance.css";

const setupArt = import.meta.env.BASE_URL + "guide/";
type LobbyDevices = ReturnType<typeof useLobbyDevices>;

const permissionCopy = {
  location: {
    name: "Location",
    purpose: "Sets your launch spot on courses that use your location.",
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
  return (
    <li className="room-setup-row">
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
  const camera = !entrance && Boolean(devices.rows.camera.action);
  const rows: [DeviceKey, boolean, boolean][] = [
    ["location", location, true],
    ["motion", motion, !location],
    ["camera", camera, devices.requiredReady],
  ];
  return {
    rows: rows.filter(([, visible]) => visible),
    locationHelp: location ? devices.locationHelp : undefined,
    message: location ? devices.status : devices.motionStatus,
  };
}

function CopyLocationRecoveryLink(): React.JSX.Element {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const address = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (status === "manual") {
      address.current?.focus();
      address.current?.select();
    }
  }, [status]);
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  return (
    <>
      <button type="button" className="secondary" onClick={() => void copy()}>
        Copy link
      </button>
      {status === "copied" && <span role="status">Link copied. Paste it into your browser.</span>}
      {status === "manual" && (
        <input
          type="text"
          ref={address}
          readOnly
          aria-label="Link to open in your browser"
          value={window.location.href}
        />
      )}
    </>
  );
}

function SetupHelp({
  message,
  locationHelp,
  entrance,
  useManualAim,
}: {
  message: string;
  locationHelp: string | undefined;
  entrance: boolean;
  useManualAim?: (() => void) | undefined;
}) {
  return (
    <div className="room-setup-help">
      {locationHelp && <p>{locationHelp}</p>}
      {!locationHelp && !message && (
        <p>Still waiting? Check your device permissions in Diagnostics.</p>
      )}
      <div className="room-setup-actions">
        {useManualAim && (
          <button type="button" className="secondary" onClick={useManualAim}>
            Aim manually
          </button>
        )}
        {locationHelp && canCopyLocationRecoveryLink(navigator.userAgent) && (
          <CopyLocationRecoveryLink />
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
  locationHelp,
}: {
  entrance: boolean;
  message: string;
  showHelp: boolean;
  locationHelp: string | undefined;
}) {
  if (!entrance) return null;
  return (
    <>
      <p role="status">{message || "Getting ready to play…"}</p>
      {showHelp && <SetupHelp message="" locationHelp={locationHelp} entrance />}
    </>
  );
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
  const { rows, locationHelp, message } = setupCardState(devices, entrance);
  const showHelp = Boolean(
    stuck ||
    devices.locationFailed ||
    locationHelp ||
    /^(Allow motion|No motion reading)/.test(message),
  );
  if (!rows.length) {
    return (
      <SetupHandoff
        entrance={entrance}
        message={message}
        showHelp={showHelp}
        locationHelp={locationHelp}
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
      {message && <p role="status">{message}</p>}
      {showHelp && (
        <SetupHelp
          message={message}
          locationHelp={locationHelp}
          entrance={entrance}
          useManualAim={devices.useManualAim}
        />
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
    }, 200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [guideOpen]);
  return elapsed;
}

function shouldOfferSetup(
  devices: LobbyDevices,
  elapsed: boolean,
  waiting: boolean,
  started: boolean,
): boolean {
  if (devices.locationHelp || devices.motionStatus.startsWith("Allow motion") || waiting || started)
    return true;
  return elapsed && Boolean(devices.rows.location.action || devices.rows.motion.action);
}

export function MobileSetupScreen({ devices }: { devices: LobbyDevices }) {
  const guideOpen = useGuideIsOpen();
  const [waiting, setWaiting] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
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
  useEffect(() => {
    if (guideOpen) return;
    return entranceMusic("music_loading_suno", setMusicPlaying);
  }, [guideOpen]);

  // Reusing an existing grant should just look like the usual short lobby handoff.
  const elapsed = useSetupReveal(guideOpen);
  const offerSetup = shouldOfferSetup(devices, elapsed, waiting, started);

  return (
    <main className="room-entrance">
      {!guideOpen && (
        <section className="room-setup" aria-label="Getting ready to play">
          <div className="room-setup-visual">
            <picture className="room-setup-art" aria-hidden="true">
              <source
                media="(prefers-reduced-motion: no-preference)"
                srcSet={setupArt + "jerry-cartwheel.webp"}
              />
              <img src={setupArt + "jerry-cartwheel-still.webp"} width={320} height={150} alt="" />
            </picture>
            <SceneAudioToggle />
            {musicPlaying && <span className="room-setup-music-credit">Music by Suno</span>}
          </div>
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
        </section>
      )}
    </main>
  );
}
