/** Only show a setup action when a player gesture or retry is actually needed. */
import { useEffect } from "react";
import { entranceCue } from "./audio/gameAudio";
import { DiagnosticsAccess } from "./diagnostics/DiagnosticsAccess";
import { BuildVersion } from "./BuildVersion";
import { useGuideIsOpen } from "./onboarding/GuideEntry";
import { RoomNavigationLink } from "./roomNavigation";
import type { useLobbyDevices } from "./useLobbyDevices";

export function LobbyPermissionPrompt({
  devices: { label, status, motionStatus, locationHelp, prepare },
}: {
  devices: ReturnType<typeof useLobbyDevices>;
}): React.JSX.Element {
  return (
    <>
      {label && (
        <button type="button" className="secondary room-lobby-setup" onClick={prepare}>
          {label}
        </button>
      )}
      {motionStatus && (
        <p className="muted" role="status">
          {motionStatus}
        </p>
      )}
      {status && (
        <p className="muted" role="status">
          {status}
        </p>
      )}
      {locationHelp && <p className="muted">{locationHelp}</p>}
    </>
  );
}

const setupArt = import.meta.env.BASE_URL + "guide/";

export function MobileSetupScreen({ devices }: { devices: ReturnType<typeof useLobbyDevices> }) {
  const guideOpen = useGuideIsOpen();
  useEffect(() => {
    if (guideOpen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return entranceCue("trick_roll", 0.42);
  }, [guideOpen]);
  return (
    <main className="room-entrance">
      <section className="panel room-entrance-card" aria-labelledby="setup-title">
        <h1 id="setup-title">Get ready to play</h1>
        {!guideOpen && (
          <picture className="room-setup-art" aria-hidden="true">
            <source
              media="(prefers-reduced-motion: no-preference)"
              srcSet={setupArt + "jerry-cartwheel.webp"}
            />
            <img src={setupArt + "jerry-cartwheel-still.webp"} width={320} height={150} alt="" />
          </picture>
        )}
        <LobbyPermissionPrompt devices={devices} />
        {!devices.label && !devices.status && !devices.motionStatus && (
          <p role="status">Checking your phone…</p>
        )}
        <RoomNavigationLink className="link-button secondary" href={import.meta.env.BASE_URL}>
          Back to room choices
        </RoomNavigationLink>
        {(devices.locationHelp || devices.status || devices.motionStatus || devices.label) && (
          <DiagnosticsAccess />
        )}
        <BuildVersion entry />
      </section>
    </main>
  );
}
