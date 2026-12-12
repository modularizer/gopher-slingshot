/** A single dialog title for a league, wherever it was opened. */
import type { LocalLeague } from "./leagueHistory";
import "./leagueHeading.css";

export function groupName(league: LocalLeague, localId?: string): string {
  const people = league.coreIds
    .filter((id) => id !== localId)
    .flatMap((id) => league.standings.find((player) => player.id === id)?.name ?? [])
    .filter(Boolean);
  if (!people.length) return "Playing group";
  const rest = people.length - 2;
  return people.slice(0, 2).join(" & ") + (rest > 0 ? ` +${String(rest)}` : "");
}

export function LeagueHeading({
  league,
  localId,
  id,
  onBack,
}: {
  league: LocalLeague;
  localId?: string | undefined;
  id?: string;
  onBack?: () => void;
}) {
  return (
    <>
      {onBack && (
        <button
          type="button"
          className="league-heading-back"
          aria-label="Back to leagues"
          title="Back to leagues"
          onClick={onBack}
          autoFocus
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      <div className="league-heading-text">
        <h3 id={id}>{groupName(league, localId)}</h3>
        <small>
          {league.matches.length} games · {league.coreIds.length} regulars
        </small>
      </div>
    </>
  );
}
