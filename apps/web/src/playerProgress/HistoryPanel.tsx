/** The player's on-device match ledger, with real standings and seeded course replays. */
import { playProfileCue } from "../audio/profileAudio";
import { lazy, Suspense, useEffect, useState } from "react";
import { gameOf } from "../games";
import { findMode } from "../locations";
import { RoomNavigationLink } from "../roomNavigation";
import { CourseHistoryIcon } from "./CourseHistoryIcon";
import { exactHistoryReplay } from "./historyReplay";
import {
  entryKey,
  entryTime,
  historyGameName,
  loadMatchHistory,
  savedMatchFinish,
  type JournalMatch,
  type MatchEntry,
  type SavedMatch,
} from "./matchLedger";
import "./historyPanel.css";

const Results = lazy(() => import("./ArchivedGameResults"));
const time = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const number = new Intl.NumberFormat();
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function getTitle(entry: MatchEntry): string {
  if ("saved" in entry) return historyGameName(entry.saved.state);
  return findMode(entry.journal.mode)?.name ?? "Older match";
}

function ownScore(entry: MatchEntry): number {
  if ("journal" in entry)
    return entry.journal.rounds.reduce((total, { score }) => total + score, 0);
  const { state, localId } = entry.saved;
  return state.players.find(({ id }) => id === localId)?.total ?? 0;
}

function countLabel(entry: MatchEntry): string {
  const n = "saved" in entry ? entry.saved.state.rounds : entry.journal.rounds.length;
  const label = n === 1 ? "round" : "rounds";
  if ("journal" in entry) return `${String(n)} ${label} saved`;
  if (entry.saved.state.phase === "reveal")
    return `${String(entry.saved.state.round + 1)}/${String(n)} ${label}`;
  return `${String(n)} ${label}`;
}

function OwnRounds({ rounds }: { rounds: JournalMatch["rounds"] }) {
  return (
    <ol className="match-history-rounds">
      {rounds.map((round) => (
        <li key={round.round}>
          <span>
            <b>{round.to}</b>
            <small>
              Round {round.round} · {round.from}
            </small>
          </span>
          <strong>{number.format(round.score)}</strong>
        </li>
      ))}
    </ol>
  );
}

function SelectedMatch({ match, close }: { match: SavedMatch; close: () => void }) {
  if (match.state.phase === "complete")
    return (
      <Suspense fallback={<p role="status">Opening results…</p>}>
        <Results match={match} back={close} />
      </Suspense>
    );
  return (
    <section className="match-history-partial" aria-label="Saved round results">
      <ul className="match-history-rounds">
        {[...match.state.players]
          .filter((player) => !player.spectator)
          .sort((a, b) => b.total - a.total)
          .map((player) => (
            <li key={player.id}>
              <b>
                {player.name}
                {player.id === match.localId ? " (you)" : ""}
              </b>
              <strong>{number.format(player.total)}</strong>
            </li>
          ))}
      </ul>
    </section>
  );
}

function GameActionIcon({ replay = false }: { replay?: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={replay ? "M3 4v6h6M3.5 10a8.5 8.5 0 1 1 .9 7" : "M5 19h14M7 15v-3m5 3V5m5 10V9"} />
    </svg>
  );
}

function MatchSummary({ entry, open }: { entry: MatchEntry; open: () => void }) {
  const replay =
    "saved" in entry ? exactHistoryReplay(entry.saved, import.meta.env.BASE_URL) : undefined;
  const stamp = entryTime(entry);
  const title = getTitle(entry);
  const placement = "saved" in entry ? savedMatchFinish(entry.saved) : undefined;
  const course =
    "saved" in entry
      ? entry.saved.state.dailyCourse
        ? "daily"
        : gameOf(entry.saved.state).targets
      : entry.journal.mode;
  const action =
    "saved" in entry && entry.saved.state.phase === "complete" ? "Results" : "Saved rounds";
  return (
    <li className="match-history-card">
      <CourseHistoryIcon course={course} />
      <div className="match-history-name">
        <b title={title}>{title}</b>
        <time dateTime={new Date(stamp).toISOString()} title={time.format(stamp)}>
          {date.format(stamp)}
        </time>
      </div>
      <div className="match-history-score">
        <strong>{number.format(ownScore(entry))}</strong>
        <small>
          {placement
            ? `#${number.format(placement.place)} of ${number.format(placement.total)}`
            : countLabel(entry)}
        </small>
      </div>
      <div className="match-history-actions">
        <button
          type="button"
          className="secondary"
          aria-label={action}
          title={action}
          onClick={open}
        >
          <GameActionIcon />
        </button>
        {replay && (
          <RoomNavigationLink
            className="link-button"
            href={replay}
            aria-label="Replay course"
            title="Replay course"
          >
            <GameActionIcon replay />
          </RoomNavigationLink>
        )}
      </div>
    </li>
  );
}

export default function HistoryPanel() {
  const [entries, setEntries] = useState<MatchEntry[]>();
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<MatchEntry>();
  const [limit, setLimit] = useState(30);
  useEffect(() => {
    let mounted = true;
    void loadMatchHistory()
      .then((rows) => {
        if (mounted) setEntries(rows);
      })
      .catch(() => {
        if (mounted) setError(true);
      });
    return () => {
      mounted = false;
    };
  }, []);
  if (!entries)
    return <p role="status">{error ? "Couldn’t open match history." : "Opening your history…"}</p>;
  if (selected)
    return (
      <section className="match-history" aria-label="Past match">
        {!("saved" in selected && selected.saved.state.phase === "complete") && (
          <div className="match-history-header">
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setSelected(undefined);
              }}
            >
              ‹ Games
            </button>
            <b>{getTitle(selected)}</b>
          </div>
        )}
        {"saved" in selected ? (
          <SelectedMatch
            match={selected.saved}
            close={() => {
              setSelected(undefined);
            }}
          />
        ) : (
          <>
            <p className="match-history-note">Only your shots were saved for this match.</p>
            <OwnRounds rounds={selected.journal.rounds} />
          </>
        )}
      </section>
    );
  return (
    <section className="match-history" aria-label="Match history">
      {entries.length ? (
        <ol className="match-history-list">
          {entries.slice(0, limit).map((entry) => (
            <MatchSummary
              key={entryKey(entry)}
              entry={entry}
              open={() => {
                playProfileCue("open");
                setSelected(entry);
              }}
            />
          ))}
        </ol>
      ) : (
        <p>No recorded games yet. Your matches show up here after you play.</p>
      )}
      {entries.length > limit && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setLimit(limit + 30);
          }}
        >
          Show older games
        </button>
      )}
    </section>
  );
}
