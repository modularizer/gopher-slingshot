/** A single trail of challenges, with one live reward preview and on-device progress. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  achievementCatalog,
  achievementFacts,
  courseStamps,
  nextAchievement,
  trackedGoal,
  trackGoal,
  type Achievement,
  type AchievementFacts,
  type AchievementId,
} from "./achievements";
import { loadProgress } from "./progressSource";
import { challengeColor, earnedBadges, equippedOutfit, gearSlot, type RewardId } from "./rewards";
import { TrailMedal } from "./TrailMedal";
import { TrailStage } from "./TrailStage";
import "./achievementsPanel.css";

interface GoalStop {
  goal: Achievement;
  count: number;
}
function goalProgress({ goal, count }: GoalStop): string {
  return count === goal.goal ? "Earned" : `${String(count)}/${String(goal.goal)}`;
}

function makeStops(facts: AchievementFacts, owned: ReadonlySet<RewardId>): GoalStop[] {
  return achievementCatalog
    .map((goal) => ({
      goal,
      count: owned.has(goal.id) ? goal.goal : Math.min(goal.goal, goal.count(facts)),
    }))
    .sort(
      (a, b) =>
        Number(a.count >= a.goal.goal) - Number(b.count >= b.goal.goal) ||
        b.count / b.goal.goal - a.count / a.goal.goal,
    );
}

function Passport({ facts }: { facts: AchievementFacts }) {
  return (
    <div className="goal-passport" aria-label="Course stamps">
      {courseStamps.map(([id, name]) => (
        <span key={id} data-done={facts.stamps.has(id)}>
          {facts.stamps.has(id) ? "✓ " : "○ "}
          {name}
        </span>
      ))}
    </div>
  );
}

function GoalSpotlight({
  stop,
  pinned,
  pin,
  openReward,
}: {
  stop: GoalStop;
  pinned: boolean;
  pin: () => void;
  openReward: () => void;
}) {
  const { goal, count } = stop;
  const earned = count === goal.goal;
  const preview = { ...equippedOutfit(), [gearSlot(goal.id)]: goal.id };
  return (
    <article
      className="goal-spotlight"
      style={{ "--goal-gem": challengeColor(goal.id) } as CSSProperties}
    >
      <div className="goal-spotlight-art">
        <TrailStage outfit={preview} accent={goal.id} challenge />
      </div>
      <div className="goal-spotlight-copy">
        <h2 tabIndex={-1} data-goal-heading>
          {goal.name}
        </h2>
        <p>{goal.how}</p>
        <div className="goal-meter">
          <progress value={count} max={goal.goal} aria-label={goal.name + " progress"} />
          <b>{goalProgress(stop)}</b>
        </div>
        {earned ? (
          <button type="button" className="goal-spotlight-action" onClick={openReward}>
            View gear
          </button>
        ) : (
          <button
            type="button"
            className="goal-spotlight-action"
            aria-pressed={pinned}
            onClick={pin}
          >
            {pinned ? "Tracking" : "Track"}
          </button>
        )}
      </div>
    </article>
  );
}

function GoalTrail({
  stops,
  current,
  pick,
}: {
  stops: GoalStop[];
  current: AchievementId;
  pick: (id: AchievementId) => void;
}) {
  return (
    <ol className="goal-trail" aria-label="All other goals">
      {stops
        .filter(({ goal }) => goal.id !== current)
        .map((stop) => {
          const { goal, count } = stop;
          return (
            <li key={goal.id}>
              <button
                type="button"
                className="goal-trail-stop"
                data-complete={count === goal.goal}
                style={{ "--goal-gem": challengeColor(goal.id) } as CSSProperties}
                aria-label={`${goal.name}, ${count === goal.goal ? "earned" : `${String(count)} of ${String(goal.goal)}`}`}
                onClick={() => {
                  pick(goal.id);
                }}
              >
                <TrailMedal icon={goal.id} earned={count === goal.goal} showLock={false} />
                <span className="goal-trail-name">
                  <b>{goal.name}</b>
                  <span className="goal-trail-progress" aria-hidden="true">
                    <i style={{ width: `${String((count / goal.goal) * 100)}%` }} />
                  </span>
                </span>
                <small>{goalProgress(stop)}</small>
                <span className="goal-trail-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          );
        })}
    </ol>
  );
}

export function AchievementsPanel({
  initial,
  onReward,
}: {
  initial?: AchievementId | undefined;
  onReward: (id: AchievementId) => void;
}) {
  const [data, setData] = useState<{ facts: AchievementFacts; owned: Set<RewardId> }>();
  const [selected, setSelected] = useState<AchievementId | undefined>(initial);
  const [pinned, setPinned] = useState(trackedGoal);
  const [failed, setFailed] = useState(false);
  const board = useRef<HTMLElement>(null);
  const fromTrail = useRef(false);
  useEffect(() => {
    let live = true;
    void loadProgress()
      .then((progress) => {
        if (!live) return;
        const facts = achievementFacts(progress.shots);
        setData({ facts, owned: earnedBadges(progress, facts) });
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!fromTrail.current) return;
    fromTrail.current = false;
    board.current
      ?.querySelector<HTMLElement>("[data-goal-heading]")
      ?.focus({ preventScroll: true });
  }, [selected]);
  if (!data)
    return <p role="status">{failed ? "Couldn’t read your goals." : "Finding your badges…"}</p>;
  const { facts, owned } = data;
  const stops = makeStops(facts, owned);
  const next = selected ?? nextAchievement(facts, pinned, owned)?.id;
  const featured = stops.find(({ goal }) => goal.id === next) ?? stops[0];
  if (!featured) return null;
  const current = featured.goal.id;
  const earned = stops.filter(({ goal }) => owned.has(goal.id)).length;
  return (
    <section className="goals-board" aria-label="Play challenges" ref={board}>
      <GoalSpotlight
        stop={featured}
        pinned={pinned === current}
        pin={() => {
          const nextPin = pinned === current ? undefined : current;
          trackGoal(nextPin);
          setPinned(nextPin);
        }}
        openReward={() => {
          onReward(current);
        }}
      />
      {current === "passport" && <Passport facts={facts} />}
      <div className="goal-trail-heading">
        <h3>Badge trail</h3>
        <span>
          {earned}/{stops.length} earned
        </span>
      </div>
      <GoalTrail
        stops={stops}
        current={current}
        pick={(id) => {
          fromTrail.current = true;
          setSelected(id);
        }}
      />
    </section>
  );
}
