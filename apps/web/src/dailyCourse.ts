/** The exact course a daily challenge plays, derived the same way a room derives it. */
import { dailyChallenge } from "./dailyChallenge";
import { settingsFor } from "./games";
import { configureRoom, createRoom, startRoom } from "./room";

export interface DailyCourse {
  targetIds: string[];
  originIds: string[];
}

const defaultOrigin = createRoom("DAILYCOURSE", "dailyhost000", "Daily").originId;

/** Targets and per-round launch origins of a day's challenge, or undefined if it cannot start. */
export function dailyCourse(date: string, number: number): DailyCourse | undefined {
  const { game, seed } = dailyChallenge(date, number);
  const settings = settingsFor(game, defaultOrigin);
  const lobby = configureRoom(
    createRoom("DAILYCOURSE", "dailyhost000", "Daily"),
    settings.modeId,
    settings.originId,
    settings.rounds ?? 5,
    true,
    undefined,
    settings.allowPlayerOrigins,
  );
  const started = startRoom(lobby, seed);
  const originIds = started.roundOriginIds;
  return started.phase === "aim" && originIds
    ? { targetIds: started.targetIds, originIds }
    : undefined;
}

/** Whether these rounds are exactly that day's challenge course. */
export function playsDaily(
  daily: { date: string; number: number },
  rounds: readonly { targetId: string; originId: string }[],
): boolean {
  const course = dailyCourse(daily.date, daily.number);
  return (
    course !== undefined &&
    course.targetIds.length === rounds.length &&
    rounds.every(
      ({ targetId, originId }, index) =>
        targetId === course.targetIds[index] && originId === course.originIds[index],
    )
  );
}
