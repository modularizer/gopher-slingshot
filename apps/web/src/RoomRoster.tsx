/** Guest roster and standings; suppresses unrevealed scores for blind rounds. */
import { publicRoom } from "./room";
import { effectiveCostume } from "./roomCostumes";
import { costumes } from "./gopher/costumes";
import { ObserverPortrait } from "./gopher/ObserverPortrait";
import type { RoomPlayer, RoomState } from "./room";
function lobbyStatus(player: RoomPlayer): string {
  if (player.spectator) return "Watching";
  if (player.tutorial) return "In tutorial";
  return player.ready ? "Ready" : "Not ready";
}

function PlayerIdentity({
  player,
  localId,
  costumeId = player.costumeId,
}: {
  player: RoomPlayer;
  localId: string | undefined;
  costumeId?: string | undefined;
}): React.JSX.Element {
  const portrait = costumes.findIndex(({ id }) => id === costumeId);
  const outfit = costumes[portrait];
  return (
    <span className="room-player-identity">
      <span className="room-avatar" aria-hidden="true">
        {player.spectator ? <ObserverPortrait /> : <span>🐹</span>}
        {!player.spectator && outfit && (
          <img
            key={outfit.id}
            src={import.meta.env.BASE_URL + "characters/room-portraits.webp"}
            alt=""
            width={560}
            height={448}
            style={{
              left: `${((portrait % 5) * -100).toString()}%`,
              top: `${(Math.floor(portrait / 5) * -100).toString()}%`,
            }}
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
      </span>
      <span className="room-lobby-name">
        {player.name}
        {localId === player.id && <small> (you)</small>}
        {outfit && <small className="room-lobby-costume">{outfit.label}</small>}
      </span>
    </span>
  );
}

export function RoomRoster(props: {
  state: RoomState;
  localId?: string | undefined;
}): React.JSX.Element {
  const state = props.state;
  if (state.phase === "lobby") {
    return (
      <>
        <h3>
          Players <span className="room-lobby-count">{state.players.length}</span>
        </h3>
        <ul className="room-lobby-members" aria-label="Players in the room" aria-live="polite">
          {state.players.map((player) => (
            <li key={player.id} data-observer={player.spectator}>
              <PlayerIdentity
                player={player}
                localId={props.localId}
                costumeId={effectiveCostume(player, state.players)}
              />
              <span className="room-lobby-role" data-ready={player.ready}>
                {lobbyStatus(player)}
              </span>
            </li>
          ))}
        </ul>
      </>
    );
  }
  const players = [...publicRoom(state).players].sort((a, b) => b.total - a.total);
  return (
    <>
      <h3>Players</h3>
      <ol className="room-standings">
        {players.map((player) => (
          <li key={player.id} data-observer={player.spectator}>
            <PlayerIdentity player={player} localId={props.localId} />
            <small>
              {player.spectator ? "Watching · " : ""}
              {player.total.toLocaleString()} pts
              {player.submitted ? " ✓ shot sent" : ""}
            </small>
          </li>
        ))}
      </ol>
    </>
  );
}
