/** Game-first progression: your gopher, a real next goal, and a separate shotbook. */
import { playProfileCue } from "../audio/profileAudio";
import { lazy, Suspense, useRef, useState } from "react";
import { AchievementsPanel } from "./AchievementsPanel";
import { BadgeShelf, type ChooseSpecial } from "./BadgeShelf";
import { LeagueMark } from "./LeagueMark";
import type { LocalLeague } from "./leagueHistory";
import { progressTabs, type Page } from "./progressPages";
import { ProgressPanel } from "./ProgressPanel";
import type { RewardId } from "./rewards";
import "./adventureProgress.css";
import type { RoomState } from "../room";
import { PackTabIcon } from "../creatorPacks/PackTabIcon";
const HistoryPanel = lazy(() => import("./HistoryPanel"));
const MyPacks = lazy(() => import("../creatorPacks/ProfilePacks"));
const Leagues = lazy(() => import("./LeaguePanel"));

function SectionIcon({ page }: { page: Page }) {
  if (page === "packs") return <PackTabIcon />;
  if (page === "leagues") return <LeagueMark />;
  const path =
    page === "goals"
      ? "M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l8-8m-4 0h4v4"
      : page === "trophies"
        ? "M7 3h10v5a5 5 0 0 1-10 0z M12 13v5 M8 20h8 M7 5H3v2a4 4 0 0 0 4 4 M17 5h4v2a4 4 0 0 1-4 4"
        : page === "games"
          ? "M3 12a9 9 0 1 0 4-7M3 5v5h5m4-3v5l4 3"
          : "M5 4h14v16H5z M9 8h6 M9 12h6 M9 16h4";
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

export function AdventureProgress({
  solo,
  room,
  page,
  setPage,
  chooseSpecial,
  localId,
  leagueOpen,
  onLeagueOpen,
}: {
  solo: boolean;
  room: RoomState;
  page: Page;
  setPage: (page: Page) => void;
  chooseSpecial?: ChooseSpecial | undefined;
  localId?: string | undefined;
  leagueOpen: boolean;
  onLeagueOpen: (league: LocalLeague, trigger: HTMLButtonElement) => void;
}) {
  const [selected, setSelected] = useState<RewardId>();
  const trophyTab = useRef<HTMLButtonElement>(null);
  return (
    <div className="gopher-journey" hidden={leagueOpen}>
      <nav className="journey-tabs" aria-label="Player progress views">
        {progressTabs.map(([id, name]) => (
          <button
            type="button"
            key={id}
            data-page={id}
            ref={id === "trophies" ? trophyTab : undefined}
            aria-label={name}
            title={name}
            aria-pressed={page === id}
            onClick={() => {
              if (id === page) return;
              playProfileCue("tab");
              setPage(id);
            }}
          >
            <SectionIcon page={id} />
            <span>{name}</span>
          </button>
        ))}
      </nav>
      {page === "goals" && (
        <AchievementsPanel
          onReward={(id) => {
            playProfileCue("tab");
            setSelected(id);
            setPage("trophies");
            trophyTab.current?.focus();
          }}
        />
      )}
      {page === "packs" && (
        <Suspense fallback={<p role="status">Opening packs…</p>}>
          <MyPacks state={room} />
        </Suspense>
      )}
      {page === "trophies" && <BadgeShelf initial={selected} chooseSpecial={chooseSpecial} />}
      {page === "stats" && <ProgressPanel solo={solo} />}
      {page === "games" && (
        <Suspense fallback={<p role="status">Opening your history…</p>}>
          <HistoryPanel />
        </Suspense>
      )}
      {page === "leagues" && (
        <Suspense fallback={<p role="status">Opening leagues…</p>}>
          <Leagues localId={localId} onOpen={onLeagueOpen} />
        </Suspense>
      )}
    </div>
  );
}
