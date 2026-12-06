/** Only show a setup action when a player gesture or retry is actually needed. */
import { BuildVersion } from "./BuildVersion";
import { RoomNavigationLink } from "./roomNavigation";
import type { useLobbyDevices } from "./useLobbyDevices";

export function LobbyPermissionPrompt({
  devices: { label, status, motionStatus, prepare },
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
    </>
  );
}

export function MobileSetupScreen({ devices }: { devices: ReturnType<typeof useLobbyDevices> }) {
  return (
    <main className="room-entrance">
      <section className="panel room-entrance-card" aria-labelledby="setup-title">
        <h1 id="setup-title">Get ready to play</h1>
        <LobbyPermissionPrompt devices={devices} />
        {!devices.label && !devices.status && !devices.motionStatus && (
          <p role="status">Checking your phone…</p>
        )}
        <RoomNavigationLink className="link-button secondary" href={import.meta.env.BASE_URL}>
          Back to room choices
        </RoomNavigationLink>
        <BuildVersion entry />
      </section>
    </main>
  );
}
