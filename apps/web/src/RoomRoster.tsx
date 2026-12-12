/** Inline room roster and live headcount for the lobby. */
import { ProfileScore } from "./playerProgress/profileScore";
import { PlayerRatingIcon } from "./playerProgress/PlayerRatingIcon";
import { displayedPeerRating, useRoomRatings } from "./playerProgress/roomRatings";
import { effectiveCostume } from "./roomCostumes";
import { costumes } from "./gopher/costumes";
import { ObserverPortrait } from "./gopher/ObserverPortrait";
import type { RoomPlayer, RoomState } from "./room";
import { allowFullList, chooseRoster, countText, useMatchAudience } from "./matchAudience";
function lobbyStatus(player: RoomPlayer): string {
  if (player.spectator) return "Watching";
  if (player.tutorial) return "In tutorial";
  return player.ready ? "Ready" : "Not ready";
}

export function CostumePortrait({
  outfit,
  index,
}: {
  outfit: (typeof costumes)[number];
  index: number;
}) {
  const special = "unlock" in outfit;
  return (
    <img
      key={outfit.id}
      src={import.meta.env.BASE_URL + (special ? outfit.src : "characters/room-portraits.webp")}
      className={special ? "special-gopher-portrait" : undefined}
      alt=""
      width={special ? 160 : 560}
      height={special ? 160 : 448}
      style={
        special
          ? undefined
          : {
              left: `${((index % 5) * -100).toString()}%`,
              top: `${(Math.floor(index / 5) * -100).toString()}%`,
            }
      }
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}

const lobbyStartingRating = 700;

function PlayerProfileRating({
  player,
  rating,
}: {
  player: RoomPlayer;
  rating?: { rating: number; shots: number } | null | undefined;
}) {
  const starting = rating === null;
  return (
    <ProfileScore
      id={player.id}
      name={player.name}
      label={
        rating
          ? `Skill rating ${String(rating.rating)}`
          : starting
            ? `Starting skill rating ${lobbyStartingRating.toString()}`
            : "Reading skill rating"
      }
    >
      <PlayerRatingIcon
        rating={starting ? lobbyStartingRating : (rating?.rating ?? null)}
        shots={rating?.shots ?? 0}
        starting={starting}
      />
    </ProfileScore>
  );
}

function PlayerIdentity({
  player,
  localId,
  costumeId = player.costumeId,
  rating,
}: {
  player: RoomPlayer;
  localId: string | undefined;
  costumeId?: string | undefined;
  rating?: { rating: number; shots: number } | null | undefined;
}): React.JSX.Element {
  const portrait = costumes.findIndex(({ id }) => id === costumeId);
  const outfit = costumes[portrait];
  return (
    <span className="room-player-identity">
      <span className="room-avatar" aria-hidden="true">
        {player.spectator ? <ObserverPortrait /> : <span>🐹</span>}
        {!player.spectator && outfit && <CostumePortrait outfit={outfit} index={portrait} />}
      </span>
      <span className="room-lobby-name" title={player.name}>
        <span className="room-lobby-name-line">
          <span className="room-lobby-player-label">
            {player.name}
            {localId === player.id && <small> (you)</small>}
          </span>
          <PlayerProfileRating player={player} rating={rating} />
        </span>
        {outfit && <small className="room-lobby-costume">{outfit.label}</small>}
      </span>
    </span>
  );
}

export function RoomHeadcount({ state }: { state: RoomState }): React.JSX.Element {
  const audience = useMatchAudience(state.code);
  const count = audience?.count ?? { value: state.players.length, exact: true };
  const limited = !allowFullList(state.players.length);
  const shown = chooseRoster(state.players, undefined).length;
  const scope = audience ? "players in match" : "in room";
  const scopeNote = limited
    ? shown.toString() + " shown"
    : audience
      ? shown.toString() + " here"
      : "";
  const title = countText(count) + " " + scope + (scopeNote ? " · " + scopeNote : "");
  return (
    <span className="room-lobby-headcount" role="status" title={title}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        aria-hidden="true"
      >
        <circle cx="9" cy="7" r="3" />
        <path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M16 4.2a3 3 0 0 1 0 5.6M21 20v-2a5 5 0 0 0-3.5-4.8" />
      </svg>
      <span aria-hidden="true">
        {countText(count, !count.exact || count.value >= 100_000)}
        {scopeNote && <small className="room-roster-scope"> · {scopeNote}</small>}
      </span>
      <span className="room-headcount-a11y">{title}</span>
    </span>
  );
}

export function RoomRoster({
  state,
  localId,
}: {
  state: RoomState;
  localId?: string | undefined;
}): React.JSX.Element {
  const audience = useMatchAudience(state.code);
  const members = chooseRoster(state.players, localId);
  const local = members.find((player) => player.id === localId);
  const visible = local ? [local, ...members.filter((player) => player !== local)] : members;
  const ratings = useRoomRatings(state.code, localId, state.phase);
  const label = audience ? "Players and observers in your group" : "Players and observers";
  return (
    <ul className="room-lobby-members" aria-label={label} tabIndex={0}>
      {visible.map((player) => (
        <li key={player.id} data-observer={player.spectator}>
          <PlayerIdentity
            player={player}
            localId={localId}
            rating={
              player.id === localId
                ? ratings.own
                : (displayedPeerRating(ratings.profiles, ratings.peers, player.id) ?? null)
            }
            costumeId={effectiveCostume(player, state.players, state.costumeSharing)}
          />
          <span className="room-lobby-role" data-ready={player.ready}>
            {lobbyStatus(player)}
          </span>
        </li>
      ))}
    </ul>
  );
}
