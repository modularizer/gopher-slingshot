/** An opt-in migration prompt and a live flock of players who independently accepted. */
import { createContext, useEffect, useId, useRef, useSyncExternalStore } from "react";
import type { LobbyMigrationCoordinator } from "./lobbyMigrationCoordinator";
import type { MigrationInvitation } from "./roomMigrationChannel";
import { useMigrationMedia } from "./migrationMedia";
import "./lobbyMigration.css";

export const LobbyMigration = createContext<LobbyMigrationCoordinator | null>(null);

function MigrationFilm(): React.JSX.Element {
  const source = useMigrationMedia("gopher-geese-mobile.mp4.b64", "video/mp4");
  const poster = useMigrationMedia("gopher-geese-poster.webp.b64", "image/webp");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <video
      className="migration-film"
      src={source}
      poster={poster}
      autoPlay={!reduceMotion}
      loop={!reduceMotion}
      muted
      playsInline
      aria-hidden="true"
    />
  );
}

function MigrationDialog({
  title,
  children,
  onCancel,
}: {
  title: string;
  children: React.ReactNode;
  onCancel: () => void;
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="migration-dialog"
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <MigrationFilm />
      <h2 id={id}>{title}</h2>
      <div className="migration-actions">{children}</div>
    </dialog>
  );
}

function Flock({
  invitation,
  dismiss,
}: {
  invitation: MigrationInvitation;
  dismiss: () => void;
}): React.JSX.Element {
  const sprite = useMigrationMedia("flying-gopher-centered.webp.b64", "image/webp");
  const members = invitation.accepted.map(
    (id) => invitation.members.find((member) => member.id === id)?.name ?? "Player",
  );
  return (
    <aside className="migration-flock" aria-label="Migrating players">
      <MigrationFilm />
      <header>
        <strong>{members.length} migrating</strong>
        <button
          type="button"
          className="secondary"
          aria-label="Dismiss migration"
          onClick={dismiss}
        >
          ×
        </button>
      </header>
      <ul aria-live="polite">
        {invitation.accepted.map((id, index) => (
          <li key={id}>
            {sprite && <img src={sprite} alt="" />}
            <span>{members[index]}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function LobbyMigrationOverlay({
  coordinator,
  navigate,
}: {
  coordinator: LobbyMigrationCoordinator;
  navigate: (address: string, freshCode?: string, create?: boolean) => void;
}): React.JSX.Element | null {
  const { proposal, incoming, flock } = useSyncExternalStore(
    coordinator.subscribe,
    coordinator.current,
  );
  if (proposal)
    return (
      <MigrationDialog
        title={`Invite ${proposal.count.toString()} other ${proposal.count === 1 ? "player" : "players"} to migrate?`}
        onCancel={() => {
          coordinator.cancelProposal();
        }}
      >
        <button
          type="button"
          onClick={() => {
            coordinator.answerProposal(true);
          }}
        >
          Invite all
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            coordinator.answerProposal(false);
          }}
        >
          Go alone
        </button>
      </MigrationDialog>
    );
  if (incoming) {
    const { invitation } = incoming;
    const name =
      invitation.members.find((member) => member.id === invitation.offer.from)?.name ?? "A player";
    return (
      <MigrationDialog
        title={`${name} is migrating to another room`}
        onCancel={() => {
          coordinator.answerInvitation(false, navigate);
        }}
      >
        <button
          type="button"
          onClick={() => {
            coordinator.answerInvitation(true, navigate);
          }}
        >
          Migrate with them
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            coordinator.answerInvitation(false, navigate);
          }}
        >
          Stay here
        </button>
      </MigrationDialog>
    );
  }
  return flock ? (
    <Flock
      invitation={flock}
      dismiss={() => {
        coordinator.dismissFlock();
      }}
    />
  ) : null;
}
