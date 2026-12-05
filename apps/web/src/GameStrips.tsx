/** The lobby's game choices: where shots start, what they aim at, and how many rounds. */
import { ChoiceStrip } from "./ChoiceStrip";
import { places } from "./locations";
import { PlaceOptions } from "./PlaceOptions";
import {
  defaultDestination,
  destinations,
  gameOf,
  isCustomSegment,
  isOriginSet,
  originSets,
  targetSets,
  type Game,
} from "./games";
import type { RoomState } from "./room";

const roundChoices = [3, 5, 10];

/** The destination to keep, or fall back to, when the origin set changes the kind of target. */
export function targetsFor(origins: string, current: string): string {
  if (origins === "each") {
    return destinations.some(({ id }) => id === current) ? current : defaultDestination;
  }
  return targetSets.some(({ id }) => id === current) || isCustomSegment(current)
    ? current
    : "world";
}

function OriginStrip({ game, onGame }: { game: Game; onGame: (game: Game) => void }) {
  const named = originSets.map(({ id, name }) => ({ id, label: name }));
  const options = isOriginSet(game.origins)
    ? named
    : [...named, { id: game.origins, label: "Custom places" }];
  return (
    <ChoiceStrip
      label="Launch from"
      value={game.origins}
      options={options}
      onChange={(origins) => {
        onGame({ origins, targets: targetsFor(origins, game.targets) });
      }}
    />
  );
}

function TargetStrip({ game, onGame }: { game: Game; onGame: (game: Game) => void }) {
  if (game.origins === "each") {
    return (
      <label className="room-destination">
        <strong>Shoot at</strong>
        <select
          value={game.targets}
          onChange={(event) => {
            onGame({ origins: "each", targets: event.target.value });
          }}
        >
          <PlaceOptions places={places} />
        </select>
      </label>
    );
  }
  const named = targetSets.map(({ id, name }) => ({ id, label: name }));
  const options = isCustomSegment(game.targets)
    ? [...named, { id: game.targets, label: "Custom places" }]
    : named;
  return (
    <label className="room-destination">
      <strong>Shoot at</strong>
      <select
        value={game.targets}
        onChange={(event) => {
          onGame({ ...game, targets: event.target.value });
        }}
      >
        {options.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function GameStrips({
  state,
  onGame,
}: {
  state: RoomState;
  onGame: (game: Game) => void;
}): React.JSX.Element {
  const game = gameOf(state);
  const rounds = roundChoices.includes(state.rounds)
    ? roundChoices
    : [...roundChoices, state.rounds];
  return (
    <>
      <OriginStrip game={game} onGame={onGame} />
      <TargetStrip game={game} onGame={onGame} />
      {game.origins === "each" ? (
        <p className="muted">
          One round for each player’s location, all aimed at one destination. Each player shares
          where they are with this room, rounded to about 100 m.
        </p>
      ) : (
        <ChoiceStrip
          label="Rounds"
          value={state.rounds}
          options={rounds.sort((a, b) => a - b).map((id) => ({ id, label: id.toString() }))}
          onChange={(next) => {
            onGame({ ...game, rounds: next });
          }}
        />
      )}
    </>
  );
}
