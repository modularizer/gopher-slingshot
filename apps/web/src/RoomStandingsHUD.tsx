/** Live room standings, using published totals so blind rounds never leak scores. */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { publicRoom, type RoomPlayer, type RoomState } from "./room";
import { roomPlayerColors } from "./roomMatchColors";
import "./roomStandingsHUD.css";
import {
  allowFullList,
  matchesAudience,
  useMatchAudience,
  type MatchAudience,
} from "./matchAudience";
import { ProfileScore } from "./playerProgress/profileScore";
import { GlobalStandings } from "./GlobalStandings";
import { podiumAndViewer } from "./podiumResults";

const wideScreen = "(min-width: 1120px)";

interface Standing {
  player: RoomPlayer;
  place: number | undefined;
}

export function rankPlayers(players: readonly RoomPlayer[]): Standing[] {
  // A player who switches to observing keeps their earned score, but
  // spectators do not occupy places in the active competition.
  const ranked = players.filter((player) => !player.spectator).sort((a, b) => b.total - a.total);
  let place = 0;
  return [
    ...ranked.map((player, index) => {
      if (ranked[index - 1]?.total !== player.total) place = index + 1;
      return { player, place };
    }),
    ...players
      .filter((player) => player.spectator)
      .map((player) => ({
        player,
        place: undefined,
      })),
  ];
}

function launchMark(player: RoomPlayer): string {
  if (player.spectator) return "";
  return player.submitted ? "🚀 Launched" : "⏳ Aiming";
}

function StandingRows({
  standings,
  localId,
  showLaunch = false,
  colors,
}: {
  standings: Standing[];
  localId: string | undefined;
  showLaunch?: boolean;
  colors: ReadonlyMap<string, string>;
}): React.JSX.Element {
  return (
    <ul className="standings-hud-rows">
      {standings.map(({ player, place }) => (
        <li key={player.id} data-current={player.id === localId} data-watching={player.spectator}>
          <span
            className="standings-hud-place"
            aria-label={place === undefined ? "Watching" : `Place ${place.toString()}`}
          >
            {place ?? "–"}
          </span>
          <span
            className="standings-hud-name"
            title={player.name}
            style={{ color: player.spectator ? undefined : colors.get(player.id) }}
          >
            {player.name}
            {player.id === localId && <span className="standings-hud-you"> (you)</span>}
            {showLaunch && (
              <small className="standings-hud-launch" data-launched={player.submitted}>
                {launchMark(player)}
              </small>
            )}
          </span>
          <ProfileScore
            className="standings-hud-score"
            id={player.id}
            name={player.name}
            label={`${player.total.toLocaleString()} points`}
          >
            {player.total.toLocaleString()}
          </ProfileScore>
        </li>
      ))}
    </ul>
  );
}

function Crown(): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m3 6.5 4.7 4L12 4l4.3 6.5 4.7-4-2.2 11h-13.6zM6 21h12" />
    </svg>
  );
}

function HudContents({
  audience,
  state,
  colors,
  rows,
  localId,
}: {
  audience: MatchAudience | undefined;
  state: RoomState;
  colors: ReadonlyMap<string, string>;
  rows: Standing[];
  localId: string | undefined;
}) {
  if (audience) {
    const board = matchesAudience(audience, state.matchId) ? audience.live : undefined;
    return <GlobalStandings count={audience.count} board={board} localId={localId} />;
  }
  const full = allowFullList(rows.length);
  const scope = full
    ? rows
    : podiumAndViewer(
        rows.map((row) => ({ ...row, id: row.player.id })),
        localId,
      );
  return (
    <>
      <StandingRows colors={colors} standings={scope} localId={localId} showLaunch />
      {!full && (
        <footer className="standings-count-note">{rows.length.toLocaleString()} in room</footer>
      )}
    </>
  );
}

export function RoomStandingsHUD({
  state,
  localId,
}: {
  state: RoomState;
  localId: string | undefined;
}): React.JSX.Element {
  const audience = useMatchAudience(state.code);
  const standings = useMemo(
    () => (audience ? [] : rankPlayers(publicRoom(state).players)),
    [state, audience],
  );
  const colors = useMemo(() => roomPlayerColors(state), [state]);
  const place = standings.find(({ player }) => player.id === localId)?.place;
  const title = useId();
  const modalId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia(wideScreen);
    function closeOnWide(): void {
      if (wide.matches) dialog.current?.close();
    }
    wide.addEventListener("change", closeOnWide);
    return () => {
      wide.removeEventListener("change", closeOnWide);
    };
  }, []);
  function show(): void {
    dialog.current?.showModal();
    setOpen(true);
  }
  function restore(): void {
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <div className="standings-hud">
      <aside className="standings-hud-rail" aria-label="Live player standings">
        <h3>
          <Crown /> Standings
        </h3>
        <HudContents
          audience={audience}
          state={state}
          colors={colors}
          rows={standings}
          localId={localId}
        />
      </aside>
      <button
        type="button"
        className="secondary standings-hud-trigger"
        ref={trigger}
        aria-haspopup="dialog"
        aria-controls={modalId}
        aria-expanded={open}
        aria-label={
          place === undefined ? "Show standings" : `Show standings, place ${place.toString()}`
        }
        onClick={show}
      >
        <Crown />
        {place !== undefined && <span aria-hidden="true">{place}</span>}
      </button>
      <dialog
        id={modalId}
        className="standings-hud-dialog"
        ref={dialog}
        aria-labelledby={title}
        onClose={restore}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <section>
          <header>
            <h3 id={title}>
              <Crown /> Standings
            </h3>
            <button
              type="button"
              className="secondary"
              aria-label="Hide standings"
              autoFocus
              onClick={() => {
                dialog.current?.close();
              }}
            >
              ×
            </button>
          </header>
          <HudContents
            audience={audience}
            state={state}
            colors={colors}
            rows={standings}
            localId={localId}
          />
        </section>
      </dialog>
    </div>
  );
}
