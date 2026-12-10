/**
 * "Build a room": pick where shots start, what they aim at, how many rounds, which compasses and
 * whether the room is private or public (with its player limits), see the address that makes, then
 * open a fresh room there or copy the link.
 */
import { useId, useRef, useState } from "react";
import { ChoiceStrip } from "./ChoiceStrip";
import { places } from "./locations";
import { PlaceOptions } from "./PlaceOptions";
import { DifficultyField } from "./DifficultyField";
import { difficultyOf } from "./roomDifficulty";
import { maxRounds, minRounds, originSets, targetSets, withDefaults, type Game } from "./games";
import { newLobbyGame } from "./lobbyPlayMode";
import { targetsFor } from "./GameStrips";
import { newCode } from "./peer";
import { publicRoomCode, type PublicRules } from "./publicLobby";
import { roomCapacity } from "./roomCostumes";
import { parseSeed } from "./courseSeed";
import type { RoomRuleDraft } from "./roomRuleQuery";
import { BuilderAdvancedRules } from "./BuilderAdvancedRules";
import { BuilderShotRules } from "./BuilderShotRules";
import type { RoomGuess } from "./roomGuess";
import { useRoomNavigation } from "./roomNavigation";
import { roomAddress, roomQuery } from "./roomRouting";
import "./roomBuilder.css";

const originHints: Record<string, string> = {
  cities: "Famous city spots, one per round.",
  each: "One round per player's location, all at one place.",
};

function TargetPicker({ game, onGame }: { game: Game; onGame: (game: Game) => void }) {
  const id = useId();
  const list = targetSets;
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
        {game.origins === "each" ? (
          <PlaceOptions places={places} />
        ) : (
          list.map(({ id: value, name }) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))
        )}
      </select>
    </div>
  );
}

function RoundsPicker({ game, onGame }: { game: Game; onGame: (game: Game) => void }) {
  const id = useId();
  if (game.origins === "each") {
    return <p className="muted">Rounds: one for each player who shares a location.</p>;
  }
  return (
    <NumberField
      id={id}
      label="Rounds"
      value={game.rounds ?? 5}
      min={minRounds}
      max={maxRounds}
      onValue={(rounds) => {
        onGame({ ...game, rounds });
      }}
    />
  );
}

/** A typed whole number: partial entries are allowed while typing, and a bad one snaps back on leaving. */
function NumberField({
  id,
  label,
  value,
  min,
  max,
  onValue,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onValue: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | undefined>();
  return (
    <div className="room-builder-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={draft ?? value.toString()}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          const next = Number(text);
          if (text !== "" && Number.isInteger(next) && next >= min && next <= max) onValue(next);
        }}
        onBlur={() => {
          const next = Number(draft);
          if (draft !== undefined && draft !== "" && Number.isFinite(next))
            onValue(Math.min(max, Math.max(min, Math.round(next))));
          setDraft(undefined);
        }}
      />
    </div>
  );
}

/** Private rooms get a random code; public ones are the shared lobby for their player limits. */
const visibilityChoices = [
  { id: "private", label: "Private (random code)", shortLabel: "Private" },
  { id: "public", label: "Public" },
  { id: "solo", label: "Just me (offline)", shortLabel: "Just me" },
] as const;
type Visibility = (typeof visibilityChoices)[number]["id"];
const defaultPlayers: PublicRules = { min: 1, max: 5 };

function PlayerLimits({
  players,
  onPlayers,
}: {
  players: PublicRules;
  onPlayers: (players: PublicRules) => void;
}) {
  const minId = useId();
  const maxId = useId();
  return (
    <div className="room-builder-pair">
      <NumberField
        id={minId}
        label="Min players"
        value={players.min}
        min={1}
        max={roomCapacity}
        onValue={(min) => {
          onPlayers({ min, max: Math.max(min, players.max, 2) });
        }}
      />
      <NumberField
        id={maxId}
        label="Max players"
        value={players.max}
        min={2}
        max={roomCapacity}
        onValue={(max) => {
          onPlayers({ min: Math.min(players.min, max), max });
        }}
      />
    </div>
  );
}

/** The builder's starting choices: the defaults, with whatever a broken link already named. */
function builderStart(guess: RoomGuess | undefined) {
  return {
    game: withDefaults(guess?.game ?? newLobbyGame()),
    visibility: guess?.visibility ?? "private",
    players: guess?.players ?? defaultPlayers,
    seed: guess?.seed ?? "",
    rules: guess?.rules,
  };
}

function rulesForVisibility(visibility: Visibility, rules: RoomRuleDraft | undefined) {
  return visibility === "public" ? undefined : rules;
}

/** Every choice that makes up a room, with the address it produces and the buttons to open it. */
function RoomBuilderFields({
  base,
  guess,
  onCreate,
}: {
  base: string;
  guess?: RoomGuess | undefined;
  onCreate?: (() => void) | undefined;
}): React.JSX.Element {
  const navigate = useRoomNavigation();
  const [start] = useState(() => builderStart(guess));
  const [game, setGame] = useState<Game>(start.game);
  const [code, setCode] = useState(newCode);
  const [visibility, setVisibility] = useState<Visibility>(start.visibility);
  const [players, setPlayers] = useState(start.players);
  const [copied, setCopied] = useState(false);
  const [seedText, setSeedText] = useState(start.seed);
  const [rules, setRules] = useState<RoomRuleDraft | undefined>(start.rules);
  const isPublic = visibility === "public";
  const roomCode = isPublic ? publicRoomCode(players) : code;
  const seed = parseSeed(seedText.trim());
  const path =
    roomAddress(base, roomCode, withDefaults(game)) +
    roomQuery({ seed, solo: visibility === "solo", rules: rulesForVisibility(visibility, rules) });
  const link = new URL(path, window.location.origin).href;
  const change = (next: Game): void => {
    setGame(next);
    setCopied(false);
  };
  return (
    <>
      <ChoiceStrip
        label="Launch from"
        value={game.origins}
        options={originSets.map(({ id, name }) => ({
          id,
          label: name,
          ...(id === "each" && { shortLabel: "Everyone" }),
        }))}
        onChange={(origins) => {
          change({ ...game, origins, targets: targetsFor(origins, game.targets) });
        }}
      />
      {originHints[game.origins] && (
        <p className="muted room-builder-hint">{originHints[game.origins]}</p>
      )}
      <div className="room-builder-pair room-builder-course">
        <TargetPicker game={game} onGame={change} />
        <RoundsPicker game={game} onGame={change} />
      </div>
      <BuilderShotRules game={game} onGame={change} />
      <DifficultyField
        value={difficultyOf(game)}
        compassAllowed={game.compassAllowed}
        onChange={(difficulty) => {
          change({ ...game, difficulty });
        }}
      />
      <ChoiceStrip
        label="Who can join"
        value={visibility}
        options={visibilityChoices}
        onChange={(next) => {
          setVisibility(next);
          setCopied(false);
        }}
      />
      {isPublic && (
        <PlayerLimits
          players={players}
          onPlayers={(next) => {
            setPlayers(next);
            setCopied(false);
          }}
        />
      )}
      {!isPublic && (
        <BuilderAdvancedRules
          game={withDefaults(game)}
          rules={rules}
          onRules={(next) => {
            setRules(next);
            setCopied(false);
          }}
        />
      )}
      <details className="room-builder-advanced room-builder-link">
        <summary>Room link &amp; seed</summary>
        <label className="room-destination">
          <strong>Course seed (optional, hex)</strong>
          <input
            value={seedText}
            maxLength={8}
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={seedText.trim() !== "" && seed === undefined}
            placeholder="1a2b3c4d"
            onChange={(event) => {
              setSeedText(event.target.value);
              setCopied(false);
            }}
          />
        </label>
        {seedText.trim() !== "" && seed === undefined && (
          <p className="muted room-builder-hint" role="status">
            A seed is one to eight hex digits (0-9, a-f).
          </p>
        )}
        <code className="room-builder-path">{path}</code>
      </details>
      <div className="calibration-actions">
        <button
          type="button"
          onClick={() => {
            onCreate?.();
            navigate(path);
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
        {!isPublic && (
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
        )}
      </div>
    </>
  );
}

/** "Build a room…": the builder in a dialog, for pages that have something else to show. */
export function RoomBuilder({
  base,
  onOpen,
  compact = false,
}: {
  base: string;
  onOpen?: (() => void) | undefined;
  compact?: boolean;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  return (
    <>
      <button
        type="button"
        className="secondary"
        aria-haspopup="dialog"
        onClick={() => {
          onOpen?.();
          dialog.current?.showModal();
        }}
      >
        {compact ? "Build room" : "Build a room…"}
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
        <RoomBuilderFields base={base} onCreate={() => dialog.current?.close()} />
      </dialog>
    </>
  );
}

/** The same builder laid out on the page itself, for pages whose whole purpose is to make a room. */
export function RoomBuilderPanel({
  base,
  guess,
}: {
  base: string;
  guess?: RoomGuess | undefined;
}): React.JSX.Element {
  const title = useId();
  return (
    <section className="room-builder room-builder-panel" aria-labelledby={title}>
      <h2 id={title}>Build a room</h2>
      <RoomBuilderFields base={base} guess={guess} />
    </section>
  );
}
