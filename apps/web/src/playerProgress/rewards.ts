/** Earned cosmetic gear: durable unlocks derived from actual local shot records. */
import { extraChallenge } from "./achievementExtras";
import {
  achievementCatalog,
  achievementFacts,
  type AchievementFacts,
  type AchievementId,
  type OriginalAchievementId,
} from "./achievements";
import type { playerProgress } from "./summarize";

type Progress = ReturnType<typeof playerProgress>;
interface Badge {
  id: string;
  name: string;
  gear: string;
  icon: string;
  goal: number;
  count: (progress: Progress) => number;
  requirement: string;
}

export const badges = [
  {
    id: "trail-pin",
    name: "Trailblazer",
    gear: "Enamel trail pin",
    icon: "✦",
    goal: 1,
    count: ({ all }) => all.landed,
    requirement: "Land your first shot.",
  },
  {
    id: "veteran-watch",
    name: "Old Hand",
    gear: "Brass compass watch",
    icon: "⏱",
    goal: 100,
    count: ({ all }) => all.shots,
    requirement: "Take 100 shots.",
  },
  {
    id: "distance-crown",
    name: "Distance Royalty",
    gear: "Golden range crown",
    icon: "♛",
    goal: 10,
    count: ({ shots }) =>
      shots.filter(
        (s) =>
          s.targetMeters >= 5_000_000 &&
          s.missMeters !== null &&
          s.missMeters <= s.targetMeters * 0.05 &&
          s.angleErrorDeg !== null &&
          s.angleErrorDeg <= 12,
      ).length,
    requirement: "Land 10 long shots within 5% of the target distance and 12° of the intended aim.",
  },
  {
    id: "jade-circlet",
    name: "Asia Ace",
    gear: "Jade compass circlet",
    icon: "◇",
    goal: 8,
    count: ({ shots }) =>
      shots.filter(
        (s) =>
          s.continent === "Asia" &&
          s.missMeters !== null &&
          s.missMeters <= Math.max(500, s.targetMeters * 0.08) &&
          s.angleErrorDeg !== null &&
          s.angleErrorDeg <= 15,
      ).length,
    requirement: "Land 8 accurate shots at destinations in Asia.",
  },
  {
    id: "wayfinder-sash",
    name: "World Wayfinder",
    gear: "Navigator’s silk sash",
    icon: "⟐",
    goal: 6,
    count: ({ continent }) =>
      Object.entries(continent).filter(
        ([name, row]) => name !== "Unclassified" && name !== "Antarctica" && row.landed >= 3,
      ).length,
    requirement: "Land three shots on each of the six featured continents.",
  },
] as const satisfies readonly Badge[];

export type TrophyId = (typeof badges)[number]["id"];
export type RewardId = TrophyId | AchievementId;
export type Slot = "head" | "chest" | "paw";
export type Outfit = Partial<Record<Slot, RewardId>>;
export const slots = ["head", "chest", "paw"] as const;
const challengeGear = {
  quiz: ["Quizmaster pin", "chest", "#ffcf80"],
  "quiz-five": ["Bookworm specs", "head", "#f9a3d0"],
  passport: ["Passport sash", "chest", "#a5f5bc"],
  both: ["Up & Under cuff", "paw", "#a6e7fa"],
  crew: ["Crew crest", "chest", "#ffe9ac"],
  radio: ["Burrow Radio headphones", "head", "#cfc1ff"],
  precision: ["Rangefinder watch", "paw", "#ffa5a1"],
  bullseye: ["Deadeye badge", "chest", "#ffeb9d"],
} as const satisfies Record<OriginalAchievementId, readonly [string, Slot, string]>;

function challengeWardrobe(id: AchievementId): readonly [string, Slot, string] {
  const extra = extraChallenge(id);
  if (extra) return [extra[1] + " pin", "chest", extra[7]];
  return challengeGear[id as OriginalAchievementId];
}

export const trophySlots: Record<TrophyId, Slot> = {
  "trail-pin": "chest",
  "veteran-watch": "paw",
  "distance-crown": "head",
  "jade-circlet": "head",
  "wayfinder-sash": "chest",
};

interface Gear extends Omit<Badge, "icon" | "count" | "id"> {
  id: RewardId;
  slot: Slot;
  count: (progress: Progress, facts: AchievementFacts) => number;
}
export const gearCatalog: readonly [Gear, ...Gear[]] = [
  { ...badges[0], slot: "chest" },

  ...badges.slice(1).map((badge) => ({
    ...badge,
    slot: trophySlots[badge.id],
    count: (progress: Progress) => badge.count(progress),
  })),
  ...achievementCatalog.map((badge) => {
    const [gear, slot] = challengeWardrobe(badge.id);
    return {
      id: badge.id,
      name: badge.name,
      gear,
      slot,
      goal: badge.goal,
      requirement: badge.how,
      count: (_progress: Progress, facts: AchievementFacts) => badge.count(facts),
    };
  }),
];

export function gearSlot(id: RewardId): Slot {
  return id in trophySlots
    ? trophySlots[id as TrophyId]
    : challengeWardrobe(id as AchievementId)[1];
}

export function challengeColor(id: AchievementId): string {
  return challengeWardrobe(id)[2];
}
const outfitKey = "gopher-wardrobe-v2";
const equippedKey = "gopher-equipped-reward-v1";
const badgeKey = "gopher-earned-rewards-v1";

/** Only stable badge IDs can select geometry or become durable unlocks. */
export function rewardId(value: string | null): value is RewardId {
  return gearCatalog.some(({ id }) => id === value);
}

export function savedBadges(): Set<RewardId> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(badgeKey) ?? "[]");
    return new Set(
      Array.isArray(value)
        ? value.filter((id: unknown): id is RewardId => typeof id === "string" && rewardId(id))
        : [],
    );
  } catch {
    return new Set();
  }
}

/** Don't revoke previously earned cosmetics if a later rating formula changes. */
export function earnedBadges(
  progress: Progress,
  facts = achievementFacts(progress.shots),
): Set<RewardId> {
  const saved = savedBadges();
  for (const badge of gearCatalog)
    if (badge.count(progress, facts) >= badge.goal) saved.add(badge.id);
  try {
    localStorage.setItem(badgeKey, JSON.stringify([...saved]));
  } catch {
    // Rewards still display; equipping requires working storage.
  }
  return saved;
}

function ownedId(value: unknown, owned: ReadonlySet<RewardId>): RewardId | undefined {
  return typeof value === "string" && rewardId(value) && owned.has(value) ? value : undefined;
}

function readOutfit(value: unknown, owned: ReadonlySet<RewardId>): Outfit {
  const result: Outfit = {};
  if (typeof value !== "object" || value === null) return result;
  for (const slot of slots) {
    const id = ownedId(Reflect.get(value, slot), owned);
    if (id && gearSlot(id) === slot) result[slot] = id;
  }
  return result;
}

export function equippedOutfit(): Outfit {
  try {
    const owned = savedBadges();
    const saved = localStorage.getItem(outfitKey);
    if (saved !== null) return readOutfit(JSON.parse(saved), owned);
    const id = ownedId(localStorage.getItem(equippedKey), owned);
    return id ? { [gearSlot(id)]: id } : {};
  } catch {
    return {};
  }
}

export function outfitItems(outfit: Outfit): RewardId[] {
  return slots.flatMap((slot) => outfit[slot] ?? []);
}

export function saveGear(id: RewardId, wear: boolean): boolean {
  try {
    if (!savedBadges().has(id)) return false;
    const slot = gearSlot(id);
    const outfit = equippedOutfit();
    if (wear) outfit[slot] = id;
    const next =
      !wear && outfit[slot] === id
        ? Object.fromEntries(Object.entries(outfit).filter(([key]) => key !== slot))
        : outfit;
    localStorage.setItem(outfitKey, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
