/** A stable list of play goals with previews and actions beside the selected goal. */
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import {
  achievementFacts,
  courseStamps,
  trackedGoal,
  trackGoal,
  type AchievementFacts,
  type AchievementId,
} from "./achievements";
import { GoalAccuracyTrend, GoalProgressCard } from "./GoalProgressCard";
import { goalRewards, goalStops, type GoalStop } from "./goalDisplay";
import { loadProgress } from "./progressSource";
import { challengeColor, earnedBadges, gearSlot, type RewardId } from "./rewards";
import { GoalRewardIcon } from "./GoalRewardIcon";
import { TrailStage } from "./TrailStage";
import "./achievementsPanel.css";

function Passport({ facts }: { facts: AchievementFacts }) {
  return (
    <ul className="goal-passport" aria-label="Course stamps">
      {courseStamps.map(([id, name]) => (
        <li key={id} data-done={facts.stamps.has(id)}>
          <span aria-label={facts.stamps.has(id) ? "Complete" : "Not complete"}>
            {facts.stamps.has(id) ? "✓ " : "○ "}
          </span>
          {name}
        </li>
      ))}
    </ul>
  );
}

function GoalDetails({
  stop,
  facts,
  pinned,
  pin,
  openReward,
}: {
  stop: GoalStop;
  facts: AchievementFacts;
  pinned: boolean;
  pin: () => void;
  openReward: () => void;
}): React.JSX.Element {
  const { goal, count } = stop;
  const earned = count === goal.goal;
  const { gear, character } = goalRewards(goal.id);
  return (
    <>
      <div className="goal-detail-grid">
        <div className="goal-detail-copy">
          <p>{goal.how}</p>
          <dl>
            <dt>{earned ? "Unlocked" : "Unlocks"}</dt>
            {gear && <dd>{gear}</dd>}
            {character && (
              <dd>
                {character.label} <small>· playable gopher</small>
              </dd>
            )}
          </dl>
        </div>
        <div className="goal-detail-art">
          <TrailStage
            outfit={{ [gearSlot(goal.id)]: goal.id }}
            accent={goal.id}
            costume={character?.id}
            challenge
          />
        </div>
      </div>
      {goal.id === "passport" && <Passport facts={facts} />}
      {earned ? (
        <button type="button" className="goal-detail-action" onClick={openReward}>
          View in Wardrobe
        </button>
      ) : (
        <button
          type="button"
          className="goal-detail-action"
          aria-label="Pin goal"
          aria-pressed={pinned}
          onClick={pin}
        >
          {pinned ? "Unpin goal" : "Pin goal"}
        </button>
      )}
    </>
  );
}

function GoalStatus({ stop, pinned }: { stop: GoalStop; pinned: boolean }) {
  const { goal, count } = stop;
  return (
    <span className="goal-trail-status">
      <strong>
        {count === goal.goal ? "Earned" : `${count.toString()}/${goal.goal.toString()}`}
      </strong>
      {pinned && <small>Pinned</small>}
    </span>
  );
}

function GoalRow({
  stop,
  facts,
  expanded,
  pinned,
  toggle,
  pin,
  onReward,
}: {
  stop: GoalStop;
  facts: AchievementFacts;
  expanded: boolean;
  pinned: boolean;
  toggle: () => void;
  pin: () => void;
  onReward: () => void;
}): React.JSX.Element {
  const { goal, count } = stop;
  const { gear, character } = goalRewards(goal.id);
  const id = useId();
  return (
    <li
      className="goal-trail-row"
      data-expanded={expanded}
      style={{ "--goal-gem": challengeColor(goal.id) } as CSSProperties}
    >
      <button
        type="button"
        className="goal-trail-stop"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={toggle}
      >
        <GoalRewardIcon id={goal.id} />
        <span className="goal-trail-name">
          <strong>{goal.name}</strong>
          <small>{character?.label ?? gear}</small>
          <progress value={count} max={goal.goal} aria-label={goal.name + " progress"} />
        </span>
        <GoalStatus stop={stop} pinned={pinned} />
        <svg
          className="goal-trail-chevron"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          aria-hidden="true"
        >
          <path
            d="m3.5 5 3.5 3.5L10.5 5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <div id={id} className="goal-trail-detail" hidden={!expanded}>
        {expanded && (
          <GoalDetails stop={stop} facts={facts} pinned={pinned} pin={pin} openReward={onReward} />
        )}
      </div>
    </li>
  );
}

/** Browse progress and unlocks without changing where the rest of the goals appear. */
export function AchievementsPanel({ onReward }: { onReward: (id: AchievementId) => void }) {
  const [data, setData] = useState<{
    facts: AchievementFacts;
    owned: Set<RewardId>;
    progress: Awaited<ReturnType<typeof loadProgress>>;
  }>();
  const [selected, setSelected] = useState<AchievementId>();
  const [pinned, setPinned] = useState(trackedGoal);
  const [failed, setFailed] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const jump = useRef(false);
  useEffect(() => {
    let live = true;
    void loadProgress()
      .then((progress) => {
        if (!live) return;
        const facts = achievementFacts(progress.shots);
        setData({ facts, owned: earnedBadges(progress, facts), progress });
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    const row = list.current?.querySelector<HTMLButtonElement>("[aria-expanded=true]");
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  if (!data) return <p role="status">{failed ? "Couldn’t read your goals." : "Loading goals…"}</p>;
  const { facts, owned, progress } = data;
  const stops = goalStops(facts, owned);
  const earned = stops.filter(({ goal, count }) => count === goal.goal).length;
  const pinnedStop = stops.find(({ goal, count }) => goal.id === pinned && count < goal.goal);

  function jumpToPinned(id: AchievementId): void {
    if (selected === id) {
      const row = list.current?.querySelector<HTMLButtonElement>("[aria-expanded=true]");
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
      return;
    }
    jump.current = true;
    setSelected(id);
  }

  function togglePin(id: AchievementId): void {
    const next = pinned === id ? undefined : id;
    trackGoal(next);
    setPinned(next);
  }

  return (
    <section className="goals-board" aria-label="Goals and rewards">
      <GoalProgressCard progress={progress} />
      <GoalAccuracyTrend progress={progress} />
      <div className="goal-list-head">
        <p className="goal-count">
          {earned} of {stops.length} earned
        </p>
        {pinnedStop && (
          <button
            type="button"
            className="goal-pin-shortcut"
            onClick={() => {
              jumpToPinned(pinnedStop.goal.id);
            }}
          >
            Pinned: {pinnedStop.goal.name}
          </button>
        )}
      </div>
      <ol ref={list} className="goal-trail" aria-label="Goals">
        {stops.map((stop) => (
          <GoalRow
            key={stop.goal.id}
            stop={stop}
            facts={facts}
            expanded={stop.goal.id === selected}
            pinned={stop.goal.id === pinned && stop.count < stop.goal.goal}
            toggle={() => {
              setSelected((current) => (current === stop.goal.id ? undefined : stop.goal.id));
            }}
            pin={() => {
              togglePin(stop.goal.id);
            }}
            onReward={() => {
              onReward(stop.goal.id);
            }}
          />
        ))}
      </ol>
    </section>
  );
}
