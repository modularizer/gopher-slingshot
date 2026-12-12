/** Achievable play goals, separate from the player's skill rating. */
import { currentCityTargets, currentWorldTargets } from "../games";
import { extraChallenges } from "./achievementExtras";
import { extraAchievementMetrics } from "./achievementMetrics";
import { playedMilestone } from "./playedMilestones";
import type { MeasuredShot } from "./measure";

export const courseStamps = [
  ["world", "Standard"],
  ["cities", "Cities"],
  ["trivia", "Trivia"],
  ["daily", "Daily Challenge"],
  ["stadiums", "Stadiums"],
  ["wonders", "World Wonders"],
  ["mountains", "Mountains"],
  ["beaches", "Beaches"],
] as const;
type CourseStamp = (typeof courseStamps)[number][0];

function stamp(shot: MeasuredShot): CourseStamp | undefined {
  if (shot.daily) return "daily";
  if (shot.modeId?.startsWith("trivia")) return "trivia";
  if (shot.modeId === currentWorldTargets) return "world";
  if (shot.modeId === currentCityTargets) return "cities";
  return courseStamps.find(([id]) => id === shot.modeId)?.[0];
}

export interface AchievementFacts {
  stamps: ReadonlySet<CourseStamp>;
  triviaPlayed: boolean;
  triviaMatches: number;
  shotTypes: number;
  closeHits: number;
  sharpHits: number;
  multiplayer: boolean;
  voice: boolean;
  extra: ReturnType<typeof extraAchievementMetrics>;
}

function isNear({ targetMeters, missMeters }: MeasuredShot, fraction: number): boolean {
  return targetMeters >= 1 && missMeters !== null && missMeters <= targetMeters * fraction;
}

/** Unknown legacy match IDs can earn first-play goals, but not fabricated distinct matches. */
export function achievementFacts(
  shots: readonly MeasuredShot[],
  live = {
    multiplayer: playedMilestone("multiplayer"),
    voice: playedMilestone("voice"),
  },
): AchievementFacts {
  const stamps = new Set<CourseStamp>();
  const triviaMatches = new Set<string>();
  const shotTypes = new Set<MeasuredShot["mode"]>();
  let triviaPlayed = false;
  let closeHits = 0;
  let sharpHits = 0;
  for (const shot of shots) {
    const course = stamp(shot);
    if (course) stamps.add(course);
    if (shot.modeId?.startsWith("trivia")) {
      triviaPlayed = true;
      if (shot.matchKey) triviaMatches.add(shot.matchKey);
    }
    shotTypes.add(shot.mode);
    if (isNear(shot, 0.05)) closeHits++;
    if (isNear(shot, 0.02)) sharpHits++;
  }
  return {
    stamps,
    triviaMatches: triviaMatches.size,
    triviaPlayed,
    shotTypes: shotTypes.size,
    closeHits,
    sharpHits,
    extra: extraAchievementMetrics(shots),
    ...live,
  };
}

const originalChallenges = [
  {
    id: "quiz",
    name: "Pop Quiz",
    section: "Trivia",
    goal: 1,
    how: "Take a shot in Trivia.",
    count: (f: AchievementFacts) => Number(f.triviaPlayed),
  },
  {
    id: "quiz-five",
    name: "Trivia Regular",
    section: "Trivia",
    goal: 5,
    how: "Take a shot in five different Trivia matches.",
    count: (f: AchievementFacts) => f.triviaMatches,
  },
  {
    id: "passport",
    name: "Full Passport",
    section: "Explore",
    goal: courseStamps.length,
    how: "Take a shot in all eight featured courses.",
    count: (f: AchievementFacts) => f.stamps.size,
  },
  {
    id: "both",
    name: "Above & Below",
    section: "Practice",
    goal: 2,
    how: "Launch once and dig once.",
    count: (f: AchievementFacts) => f.shotTypes,
  },
  {
    id: "crew",
    name: "Good Company",
    section: "Together",
    goal: 1,
    how: "Finish a game where you and another player both took a shot.",
    count: (f: AchievementFacts) => Number(f.multiplayer),
  },
  {
    id: "radio",
    name: "On the Air",
    section: "Together",
    goal: 1,
    how: "Speak to or hear another player in live voice chat.",
    count: (f: AchievementFacts) => Number(f.voice),
  },
  {
    id: "precision",
    name: "Closing In",
    section: "Accuracy",
    goal: 5,
    how: "Land five shots within 5% of the distance to their target, before aim assist.",
    count: (f: AchievementFacts) => f.closeHits,
  },
  {
    id: "bullseye",
    name: "Deadeye",
    section: "Accuracy",
    goal: 10,
    how: "Land ten shots within 2% of the distance to their target, before aim assist.",
    count: (f: AchievementFacts) => f.sharpHits,
  },
] as const;

export type OriginalAchievementId = (typeof originalChallenges)[number]["id"];
export const achievementCatalog = [
  ...originalChallenges,
  ...extraChallenges.map(([id, name, section, goal, how, metric]) => ({
    id,
    name,
    section,
    goal,
    how,
    count: (facts: AchievementFacts) =>
      metric === "triviaMatches" ? facts.triviaMatches : facts.extra[metric],
  })),
] as const;

export type Achievement = (typeof achievementCatalog)[number];
export type AchievementId = Achievement["id"];

const trackKey = "gopher-tracked-goal-v1";
export function trackedGoal(): AchievementId | undefined {
  try {
    const id = globalThis.localStorage.getItem(trackKey);
    return achievementCatalog.find((entry) => entry.id === id)?.id;
  } catch {
    return undefined;
  }
}

export function trackGoal(id: AchievementId | undefined): void {
  try {
    if (id) globalThis.localStorage.setItem(trackKey, id);
    else globalThis.localStorage.removeItem(trackKey);
  } catch {
    // A pinned challenge is optional and local.
  }
}

/** Show a pinned unfinished goal or suggest an actionable one, not a skill-rank threshold. */
export function nextAchievement(
  facts: AchievementFacts,
  pin = trackedGoal(),
  earned?: ReadonlySet<string>,
): Achievement | undefined {
  const open = achievementCatalog.filter(
    (entry) => !earned?.has(entry.id) && entry.count(facts) < entry.goal,
  );
  return (
    open.find(({ id }) => id === pin) ??
    open.sort((a, b) => b.count(facts) / b.goal - a.count(facts) / a.goal)[0]
  );
}
