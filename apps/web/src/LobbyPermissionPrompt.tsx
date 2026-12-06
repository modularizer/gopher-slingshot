/** Only show a setup action when a player gesture or retry is actually needed. */
import { useEffect, useState } from "react";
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

/** Don't flash a full checklist during routine setup; only reveal it on a stall or failure. */
function useSetupNeedsAttention(devices: ReturnType<typeof useLobbyDevices>, guideOpen: boolean) {
  const needsSetup = !guideOpen && devices.active && !devices.requiredReady;
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    if (!needsSetup) return;
    const timer = window.setTimeout(() => {
      setDelayed(true);
    }, 1_750);
    return () => {
      window.clearTimeout(timer);
    };
  }, [needsSetup]);
  const failed = Boolean(devices.locationHelp) || devices.motionStatus.startsWith("Allow motion");
  return needsSetup && (failed || delayed);
}

export function MobileSetupScreen({ devices }: { devices: ReturnType<typeof useLobbyDevices> }) {
  const guideOpen = useGuideIsOpen();
  const showChecklist = useSetupNeedsAttention(devices, guideOpen);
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
        {showChecklist ? (
          <>
            <LobbyPermissionPrompt devices={devices} />
            <RoomNavigationLink className="link-button secondary" href={import.meta.env.BASE_URL}>
              Back to room choices
            </RoomNavigationLink>
            <DiagnosticsAccess />
          </>
        ) : (
          !guideOpen && (
            <p role="status">
              {devices.status ||
                (devices.requiredReady ? "Finding this room…" : "Checking your device…")}
            </p>
          )
        )}
        <BuildVersion entry />
      </section>
    </main>
  );
}
