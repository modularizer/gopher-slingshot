/** Only show a setup action when a player gesture or retry is actually needed. */
import { useEffect, useState } from "react";
import { entranceCue } from "./audio/gameAudio";
import { DiagnosticsAccess } from "./diagnostics/DiagnosticsAccess";
import { DeviceChecklist } from "./DeviceChecklist";
import { useGuideIsOpen } from "./onboarding/GuideEntry";
import { RoomNavigationLink } from "./roomNavigation";
import type { useLobbyDevices } from "./useLobbyDevices";

export function LobbyPermissionPrompt({
  devices,
}: {
  devices: ReturnType<typeof useLobbyDevices>;
}): React.JSX.Element | null {
  if (!devices.active) return null;
  return (
    <DeviceChecklist
      rows={devices.rows}
      compact={devices.requiredReady}
      locationNote={[devices.status, devices.locationHelp].filter(Boolean).join(" ")}
      motionNote={devices.motionStatus}
    />
  );
}

const setupArt = import.meta.env.BASE_URL + "guide/";

type LobbyDevices = ReturnType<typeof useLobbyDevices>;

function setupMessage(devices: LobbyDevices): string {
  if (devices.status) return devices.status;
  if (devices.rows.location.action) return "This course starts at your location.";
  if (devices.rows.motion.action) return "Use your phone’s motion to aim.";
  return "Getting ready to play…";
}

function SetupHelp({ devices }: { devices: LobbyDevices }): React.JSX.Element {
  return (
    <details className="room-setup-help">
      <summary>Trouble getting in?</summary>
      <div>
        {devices.locationHelp && <p>{devices.locationHelp}</p>}
        {devices.motionStatus && <p>{devices.motionStatus}</p>}
        <DiagnosticsAccess />
        <RoomNavigationLink className="link-button secondary" href={import.meta.env.BASE_URL}>
          Back to room choices
        </RoomNavigationLink>
      </div>
    </details>
  );
}

export function MobileSetupScreen({ devices }: { devices: LobbyDevices }) {
  const guideOpen = useGuideIsOpen();
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (guideOpen) return;
    const timer = window.setTimeout(() => {
      setWaiting(true);
    }, 4_000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [guideOpen]);
  useEffect(() => {
    if (guideOpen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return entranceCue("trick_roll", 0.42);
  }, [guideOpen]);
  const next = devices.rows.location.action ?? devices.rows.motion.action;
  const offerHelp =
    waiting || Boolean(devices.locationHelp) || devices.motionStatus.startsWith("Allow motion");
  return (
    <main className="room-entrance">
      {!guideOpen && (
        <section className="room-setup" aria-label="Getting ready to play">
          <picture className="room-setup-art" aria-hidden="true">
            <source
              media="(prefers-reduced-motion: no-preference)"
              srcSet={setupArt + "jerry-cartwheel.webp"}
            />
            <img src={setupArt + "jerry-cartwheel-still.webp"} width={320} height={150} alt="" />
          </picture>
          <p role="status">{setupMessage(devices)}</p>
          {next && (
            <button type="button" onClick={next.run}>
              {next.label}
            </button>
          )}
          {offerHelp && <SetupHelp devices={devices} />}
        </section>
      )}
    </main>
  );
}
