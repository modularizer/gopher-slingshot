/** Game-first progression: your gopher, a real next goal, and a separate shotbook. */
import { playProfileCue } from "../audio/profileAudio";
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { AchievementsPanel } from "./AchievementsPanel";
import {
  achievementFacts,
  nextAchievement,
  type Achievement,
  type AchievementId,
} from "./achievements";
import { BadgeShelf, type ChooseSpecial } from "./BadgeShelf";
import { LeagueMark } from "./LeagueMark";
import type { LocalLeague } from "./leagueHistory";
import { progressTabs, type Page } from "./progressPages";
import { ProgressPanel } from "./ProgressPanel";
import { loadProgress } from "./progressSource";
import { badges, earnedBadges, equippedOutfit, type RewardId } from "./rewards";
import { establishedShots, shotQuality, type playerProgress } from "./summarize";
import { TrailMedal } from "./TrailMedal";
import "./adventureProgress.css";
import type { RoomState } from "../room";
import { PackTabIcon } from "../creatorPacks/PackTabIcon";
import { TrailStage } from "./TrailStage";
const HistoryPanel = lazy(() => import("./HistoryPanel"));
const MyPacks = lazy(() => import("../creatorPacks/ProfilePacks"));
const Leagues = lazy(() => import("./LeaguePanel"));
type Progress = ReturnType<typeof playerProgress>;
type Trophy = (typeof badges)[number];

function SectionIcon({ page }: { page: Page }) {
  if (page === "packs") return <PackTabIcon />;
  if (page === "leagues") return <LeagueMark />;
  const path =
    page === "trail"
      ? "M3 16l6-7 4 4 4-8 4 2 M18 5h3v4"
      : page === "goals"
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

const ranks = [
  { name: "Scout", at: 0 },
  { name: "Pathfinder", at: 500 },
  { name: "Wayfinder", at: 750 },
  { name: "Ace", at: 900 },
] as const;

function trailRank(progress: Progress): { name: string; next?: string } {
  const shots = progress.all.shots;
  if (shots < establishedShots)
    return { name: "Rookie", next: String(establishedShots - shots) + " to establish" };
  const score = progress.rating ?? 0;
  const current = [...ranks].reverse().find(({ at }) => score >= at) ?? ranks[0];
  const next = ranks.find(({ at }) => score < at);
  return next
    ? { name: current.name, next: String(next.at - score) + " pts to " + next.name }
    : { name: current.name };
}

function TrailHero({ progress }: { progress: Progress }) {
  const equipped = equippedOutfit();
  const rank = trailRank(progress);
  return (
    <div className="trail-hero">
      <TrailStage outfit={equipped} portrait />
      <div className="trail-hero-copy">
        <TrailMedal icon="compass" className="trail-hero-medal" />
        <div className="trail-kicker">Skill rating</div>
        <b className="trail-score">{progress.rating ?? "—"}</b>
        <span className="trail-hero-title">{rank.name}</span>
        <span className="trail-shot-count">{progress.all.shots.toLocaleString()} shots</span>
        {rank.next && <span className="trail-rank-next">{rank.next}</span>}
      </div>
    </div>
  );
}

function nearestTrophy(progress: Progress, earned: ReadonlySet<RewardId>): Trophy | undefined {
  return [...badges]
    .filter(({ id }) => !earned.has(id))
    .sort((a, b) => b.count(progress) / b.goal - a.count(progress) / a.goal)[0];
}

function TrophyQuest({
  trophy,
  progress,
  open,
}: {
  trophy: Trophy | undefined;
  progress: Progress;
  open: () => void;
}) {
  if (!trophy)
    return (
      <button type="button" className="trail-quest" onClick={open}>
        <TrailMedal icon="distance-crown" />
        <span>
          <small>Collection complete</small>
          <b>All five trophies earned</b>
        </span>
        <span aria-hidden="true">›</span>
      </button>
    );
  const count = Math.min(trophy.count(progress), trophy.goal);
  return (
    <button type="button" className="trail-quest" onClick={open}>
      <TrailMedal icon={trophy.id} />
      <span className="trail-quest-copy">
        <small>Next unlock · {trophy.gear}</small>
        <b>{trophy.name}</b>
        <span className="trail-quest-bar">
          <progress value={count} max={trophy.goal} aria-label={trophy.name + " progress"} />
          <span>
            {count}/{trophy.goal}
          </span>
        </span>
      </span>
      <span className="trail-quest-arrow" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

function AccuracyTrail({ progress }: { progress: Progress }) {
  const gradient = useId();
  const recent = progress.shots.slice(0, 32).reverse().map(shotQuality);
  if (recent.length < 3)
    return (
      <div className="trail-trend">
        <span>
          <b>Start your trail</b>
          <small>Take three shots to draw your flight line.</small>
        </span>
        <SectionIcon page="trail" />
      </div>
    );
  const points = recent.map((_, i) => {
    const batch = recent.slice(Math.max(0, i - 4), i + 1);
    return batch.reduce((n, score) => n + score, 0) / batch.length;
  });
  const low = Math.max(0, Math.min(...points) - 35);
  const high = Math.max(low + 160, Math.max(...points) + 35);
  const curve = points.map((n, i): [number, number] => [
    4 + (124 * i) / (points.length - 1),
    45 - (40 * (n - low)) / (high - low),
  ]);
  const line = curve.map(([x, y]) => x.toFixed(1) + "," + y.toFixed(1)).join(" ");
  const diff =
    progress.all.shots >= 40 && progress.recent !== null && progress.previous !== null
      ? Math.round(progress.recent - progress.previous)
      : null;
  return (
    <div className="trail-trend">
      <span>
        <b>
          {diff === null ? "Recent accuracy" : (diff > 0 ? "+" : "") + String(diff) + " points"}
        </b>
        <small>{diff === null ? "Your latest flight line" : "Last 20 shots vs. prior 20"}</small>
      </span>
      <svg
        role="img"
        aria-label="Rolling accuracy over recent shots"
        viewBox="0 0 135 54"
        width="134"
        height="54"
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#77e6e6" stopOpacity=".44" />
            <stop offset="1" stopColor="#77e6e6" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M4 18h124M4 34h124M4 50h124" fill="none" stroke="#7094c7" opacity=".23" />
        <polygon points={"4,51 " + line + " 128,51"} fill={"url(#" + gradient + ")"} />
        <polyline
          points={line}
          fill="none"
          stroke="#9df8e4"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={128} cy={curve.at(-1)?.[1] ?? 45} r={3.3} fill="#ffdf94" />
      </svg>
    </div>
  );
}

function AchievementQuest({
  challenge,
  progress,
  open,
}: {
  challenge: Achievement;
  progress: Progress;
  open: () => void;
}) {
  const count = challenge.count(achievementFacts(progress.shots));
  return (
    <button type="button" className="trail-quest" onClick={open}>
      <TrailMedal icon={challenge.id} />
      <span className="trail-quest-copy">
        <small>Next challenge</small>
        <b>{challenge.name}</b>
        <span className="trail-quest-bar">
          <progress max={challenge.goal} value={count} aria-label={challenge.name + " progress"} />
          <span>
            {count}/{challenge.goal}
          </span>
        </span>
      </span>
      <span className="trail-quest-arrow" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

function TrailOverview({
  open,
  goal,
}: {
  open: (target?: RewardId) => void;
  goal: (target: AchievementId) => void;
}) {
  const [data, setData] = useState<{ progress: Progress; earned: Set<RewardId> }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void loadProgress()
      .then((progress) => {
        if (active) setData({ progress, earned: earnedBadges(progress) });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  if (!data)
    return (
      <p className="journey-loading" role="status">
        {failed ? "Couldn’t read your shot history." : "Opening your trail…"}
      </p>
    );
  const { progress, earned } = data;
  const next = nearestTrophy(progress, earned);
  const challenge = nextAchievement(achievementFacts(progress.shots), undefined, earned);
  return (
    <div className="trail-overview">
      <TrailHero progress={progress} />
      {challenge ? (
        <AchievementQuest
          challenge={challenge}
          progress={progress}
          open={() => {
            goal(challenge.id);
          }}
        />
      ) : (
        <TrophyQuest
          trophy={next}
          progress={progress}
          open={() => {
            open(next?.id);
          }}
        />
      )}
      <AccuracyTrail progress={progress} />
      <div className="trail-collection" role="group" aria-label="Trophy collection">
        {badges.map(({ id, name }) => (
          <button
            type="button"
            key={id}
            aria-label={name + (earned.has(id) ? ", earned" : ", locked")}
            onClick={() => {
              open(id);
            }}
          >
            <TrailMedal icon={id} earned={earned.has(id)} />
          </button>
        ))}
      </div>
    </div>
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
  const goalsTab = useRef<HTMLButtonElement>(null);
  const [selectedGoal, setSelectedGoal] = useState<AchievementId>();
  return (
    <div className="gopher-journey" hidden={leagueOpen}>
      <nav className="journey-tabs" aria-label="Player progress views">
        {progressTabs.map(([id, name]) => (
          <button
            type="button"
            key={id}
            ref={id === "trophies" ? trophyTab : id === "goals" ? goalsTab : undefined}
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
      {page === "trail" && (
        <TrailOverview
          goal={(target) => {
            playProfileCue("tab");
            setSelectedGoal(target);
            setPage("goals");
            goalsTab.current?.focus();
          }}
          open={(target) => {
            playProfileCue("tab");
            setSelected(target);
            setPage("trophies");
            trophyTab.current?.focus();
          }}
        />
      )}
      {page === "goals" && (
        <AchievementsPanel
          initial={selectedGoal}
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
