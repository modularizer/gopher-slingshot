/** Read-only, room-scoped achievements. This protocol never carries names, locations or shots. */
import { decodeCategories, type SharedCategory } from "./ratingCategories";
import { gearCatalog, rewardId, type RewardId } from "./rewards";

export interface RoomPeerProfile {
  rating: number | null;
  /** Rounded down to five; 1 represents one to four shots. */
  shots: number;
  categories: readonly SharedCategory[];
  achievements: readonly RewardId[];
}

export const roomPeerProfilePrefix = "gopher-room-profile-v1:";
export const maxRoomPeerProfileSize = 8192;

function achievementIds(value: unknown): RewardId[] {
  if (!Array.isArray(value) || value.length > gearCatalog.length) return [];
  return [
    ...new Set(
      value.filter((id: unknown): id is RewardId => typeof id === "string" && rewardId(id)),
    ),
  ];
}

function isRating(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1000;
}

function isCount(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    (value === 1 || (value >= 0 && value <= 100_000 && value % 5 === 0))
  );
}

function noShots(shots: number, achievements: unknown): RoomPeerProfile | undefined {
  const badges = achievementIds(achievements);
  if (shots === 0 && badges.length)
    return { rating: null, shots, categories: [], achievements: badges };
  return undefined;
}

function view(value: unknown): RoomPeerProfile | undefined {
  if (!Array.isArray(value) || value.length !== 4) return;
  const row: unknown[] = value;
  const [rating, shots, categories, achievements] = row;
  if (!isCount(shots)) return;
  if (rating === null) return noShots(shots, achievements);
  if (!shots || !isRating(rating)) return;
  return {
    rating,
    shots,
    categories: decodeCategories(categories)?.filter(([, , n]) => n <= shots) ?? [],
    achievements: achievementIds(achievements),
  };
}

export function encodeRoomPeerProfile(profile: RoomPeerProfile): string | undefined {
  const clean = view([profile.rating, profile.shots, profile.categories, profile.achievements]);
  if (!clean) return;
  const message =
    roomPeerProfilePrefix +
    JSON.stringify([clean.rating, clean.shots, clean.categories, clean.achievements]);
  return message.length <= maxRoomPeerProfileSize ? message : undefined;
}

export function decodeRoomPeerProfile(frame: string): RoomPeerProfile | undefined {
  if (!frame.startsWith(roomPeerProfilePrefix) || frame.length > maxRoomPeerProfileSize) return;
  try {
    return view(JSON.parse(frame.slice(roomPeerProfilePrefix.length)));
  } catch {
    return undefined;
  }
}
