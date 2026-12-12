/** Only show a shortcut when this roster has a genuine local match in common. */
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { useProfileAudio } from "../audio/profileAudio";
import type { RoomState } from "../room";
import { supplementalIdle } from "../supplementalBudget";
import { savedMatchKey } from "./matchLedger";
import { LeagueHeading } from "./LeagueHeading";
import { LeagueMark } from "./LeagueMark";
import type { LeagueSuggestion } from "./leagueHistory";
import "./leagueShortcut.css";

const SuggestedLeague = lazy(async () => ({
  default: (await import("./LeaguePanel")).SuggestedLeague,
}));

function rosterKey(state: RoomState): string {
  return state.players
    .filter((player) => !player.spectator)
    .map(({ id }) => id)
    .sort()
    .join("|");
}

function useLeagueSuggestion(state: RoomState, enabled: boolean) {
  const key = rosterKey(state);
  const excluded = state.phase === "complete" ? savedMatchKey(state) : undefined;
  const [found, setFound] = useState<{ key: string; suggestion: LeagueSuggestion | undefined }>();
  const identity = key + ":" + (excluded ?? "");
  useEffect(() => {
    const ids = key.split("|").filter(Boolean);
    if (!enabled || ids.length < 3) return;
    let active = true;
    let cancel: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      cancel = supplementalIdle(
        () => {
          void import("./leagueSource")
            .then(({ loadLeagueSuggestion }) =>
              active ? loadLeagueSuggestion(ids, excluded) : undefined,
            )
            .then((suggestion) => {
              if (active) setFound({ key: identity, suggestion });
            })
            .catch(() => undefined);
        },
        () => active && !document.hidden,
      );
    }, 360);
    return () => {
      active = false;
      window.clearTimeout(timer);
      cancel?.();
    };
  }, [enabled, excluded, identity, key]);
  return enabled && found?.key === identity ? found.suggestion : undefined;
}

function shortcutLabel(suggestion: LeagueSuggestion | undefined, final: boolean): string {
  if (suggestion?.kind !== "league") return "Past game together";
  return final ? "League standings" : "League results";
}

function ShortcutHeading({
  view,
  localId,
  id,
  label,
}: {
  view: LeagueSuggestion | undefined;
  localId?: string | undefined;
  id: string;
  label: string;
}) {
  return view?.kind === "league" ? (
    <LeagueHeading league={view.league} localId={localId} id={id} />
  ) : (
    <h3 id={id}>{label}</h3>
  );
}

export function LeagueShortcut({
  state,
  localId,
  enabled,
}: {
  state: RoomState;
  localId?: string | undefined;
  enabled: boolean;
}) {
  const suggestion = useLeagueSuggestion(state, enabled);
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<LeagueSuggestion>();
  const final = state.phase === "complete";
  useProfileAudio(!!view, state.phase);
  if (!suggestion && !view) return null;
  const label = shortcutLabel(suggestion ?? view, final);
  return (
    <div className="league-shortcut">
      <button
        type="button"
        className="secondary league-trigger"
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        ref={trigger}
        onClick={() => {
          setView(suggestion);
          ref.current?.showModal();
        }}
      >
        <LeagueMark size={16} />
        {label === "Past game together" ? "Past game" : "League"}
      </button>
      <dialog
        className="settings-dialog"
        data-journey="true"
        ref={ref}
        data-league-detail={view?.kind === "league" ? "true" : undefined}
        aria-labelledby={headingId}
        onClose={(event) => {
          if (event.currentTarget !== event.target) return;
          setView(undefined);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.currentTarget === event.target) ref.current?.close();
        }}
      >
        <header>
          <ShortcutHeading view={view} localId={localId} id={headingId} label={label} />
          <form method="dialog">
            <button type="submit" className="secondary" autoFocus aria-label="Close league">
              ×
            </button>
          </form>
        </header>
        {view && (
          <Suspense fallback={<p role="status">Opening league…</p>}>
            <SuggestedLeague
              suggestion={view}
              localId={localId}
              initial={final ? "standings" : "games"}
            />
          </Suspense>
        )}
      </dialog>
    </div>
  );
}
