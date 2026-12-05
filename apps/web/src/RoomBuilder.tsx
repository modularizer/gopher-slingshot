/**
 * "Build a room": pick where shots start, what they aim at, how many rounds and which compasses,
 * see the address that makes, then open a fresh room there or copy the link.
 */
import { useId, useRef, useState } from "react";
import { ChoiceStrip } from "./ChoiceStrip";
import { type CompassCode, defaultCompassCode } from "./compassPolicy";
import {
  destinations,
  gameName,
  maxRounds,
  minRounds,
  originSets,
  targetSets,
  withDefaults,
  type Game,
} from "./games";
import { targetsFor } from "./GameStrips";
import { newCode } from "./peer";
import { roomAddress } from "./roomRouting";
import "./roomBuilder.css";

const compassChoices: readonly { id: CompassCode; label: string }[] = [
  { id: "nc", label: "No compass" },
  { id: "hc", label: "Heading compass" },
  { id: "hmc", label: "Heading + map" },
  { id: "mc", label: "Map first (heading allowed)" },
];

const originHints: Record<string, string> = {
  me: "Everyone shoots from where they are.",
  cities: "Famous city spots, one per round.",
  each: "One round per player's location, all at one place.",
};

function TargetPicker({ game, onGame }: { game: Game; onGame: (game: Game) => void }) {
  const id = useId();
  const list = game.origins === "each" ? destinations : targetSets;
  return (
    <div className="room-builder-field">
      <label htmlFor={id}>Shoot at</label>
      <select
        id={id}
        value={game.targets}
        onChange={(event) => {
          onGame({ ...game, targets: event.target.value });
        }}
      >
        {list.map(({ id: value, name }) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}

function RoundsPicker({ game, onGame }: { game: Game; onGame: (game: Game) => void }) {
  const id = useId();
  if (game.origins === "each") {
    return <p className="muted">Rounds: one for each player who shares a location.</p>;
  }
  const rounds = game.rounds ?? 5;
  return (
    <div className="room-builder-field">
      <label htmlFor={id}>Rounds: {rounds.toString()}</label>
      <input
        id={id}
        type="range"
        min={minRounds}
        max={maxRounds}
        value={rounds}
        onChange={(event) => {
          onGame({ ...game, rounds: Number(event.target.value) });
        }}
      />
    </div>
  );
}

export function RoomBuilder({ base }: { base: string }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [game, setGame] = useState<Game>({
    origins: "me",
    targets: "world",
    rounds: 5,
    compass: defaultCompassCode,
  });
  const [code, setCode] = useState(newCode);
  const [copied, setCopied] = useState(false);
  const path = roomAddress(base, code, withDefaults(game));
  const link = new URL(path, window.location.origin).href;
  const change = (next: Game): void => {
    setGame(next);
    setCopied(false);
  };
  return (
    <>
      <button
        type="button"
        className="secondary"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        Build a room…
      </button>
      <dialog
        className="settings-dialog room-builder"
        ref={dialog}
        aria-labelledby={title}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <header>
          <h3 id={title}>Build a room</h3>
          <button
            type="button"
            className="secondary"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        <ChoiceStrip
          label="Launch from"
          value={game.origins}
          options={originSets.map(({ id, name }) => ({ id, label: name }))}
          onChange={(origins) => {
            change({ ...game, origins, targets: targetsFor(origins, game.targets) });
          }}
        />
        <p className="muted">{originHints[game.origins]}</p>
        <TargetPicker game={game} onGame={change} />
        <RoundsPicker game={game} onGame={change} />
        <ChoiceStrip
          label="Compass"
          value={game.compass ?? defaultCompassCode}
          options={compassChoices}
          onChange={(compass) => {
            change({ ...game, compass });
          }}
        />
        <p className="room-builder-summary">
          {gameName(game)}
          {game.origins === "each" ? "" : ` · ${(game.rounds ?? 5).toString()} rounds`} ·{" "}
          {compassChoices.find(({ id }) => id === game.compass)?.label}
        </p>
        <code className="room-builder-path">{path}</code>
        <div className="calibration-actions">
          <button
            type="button"
            onClick={() => {
              location.assign(path);
            }}
          >
            Create room
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(link).then(() => {
                setCopied(true);
              });
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setCode(newCode());
              setCopied(false);
            }}
          >
            New code
          </button>
        </div>
      </dialog>
    </>
  );
}
