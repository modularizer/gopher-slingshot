/** Room connection feedback and the useful pre-connection lobby shell. */
import { RoomInvite } from "./RoomInvite";
import { RoomConnectionWarning } from "./RoomConnectionWarning";
import { RoomNameEditor } from "./RoomNameEditor";

/** Progress chatter stays available to screen readers but is not shown. */
const transientStatus = /^(Finding this room|Connecting to room)/;

/** Keep room lookup and non-blocking lobby controls visible together. */
export function RoomConnectionStatus({
  code,
  connection,
  active,
  name,
  current,
  onName,
  lobby,
  watchOnly,
  canRetry,
  onRetry,
}: {
  lobby: React.ReactNode;
  watchOnly: boolean;
  code: string;
  connection: string;
  active: boolean;
  name: string;
  current: string;
  onName: (name: string) => void;
  canRetry: boolean;
  onRetry: () => void;
}): React.JSX.Element | null {
  const status = connection ? (
    <p role="status" className={transientStatus.test(connection) ? "room-status-quiet" : "muted"}>
      {connection}
    </p>
  ) : null;
  if (active) return canRetry ? null : status;
  return (
    <section className="panel">
      <RoomInvite code={code} />
      {watchOnly ? <RoomNameEditor name={name} current={current} onSave={onName} /> : lobby}
      {canRetry ? (
        <div className="room-connection-warning-detached">
          <RoomConnectionWarning message={connection} onRetry={onRetry} />
        </div>
      ) : (
        status
      )}
    </section>
  );
}

/** Keep the game phase marked while the final standings module loads. */
export function FinalResultsPending(): React.JSX.Element {
  return (
    <p role="status" data-game-phase="complete">
      Opening final results…
    </p>
  );
}

/** True only after this player's seat (including a spectator seat) is present. */
export function hasJoinedRoom(view: { me?: unknown } | null): boolean {
  return Boolean(view?.me);
}
