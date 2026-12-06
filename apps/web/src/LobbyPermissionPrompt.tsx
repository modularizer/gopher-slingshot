/** Only show a setup action when a player gesture or retry is actually needed. */
import { useEffect } from "react";
import { entranceCue } from "./audio/gameAudio";
import { DiagnosticsAccess } from "./diagnostics/DiagnosticsAccess";
import { DeviceChecklist } from "./DeviceChecklist";
import { BuildVersion } from "./BuildVersion";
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
        {devices.requiredReady && !guideOpen && <p role="status">Finding this room…</p>}
        <RoomNavigationLink className="link-button secondary" href={import.meta.env.BASE_URL}>
          Back to room choices
        </RoomNavigationLink>
        {devices.active && <DiagnosticsAccess />}
        <BuildVersion entry />
      </section>
    </main>
  );
}
