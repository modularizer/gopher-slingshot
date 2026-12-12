/** A cosmetic surprise for at most one ordinary round in an occasional offline match. */
import { hashSeed } from "./seededRandom";

export interface VacationRoom {
  turnSeconds?: number | undefined;
  turnEndsAt?: number | null | undefined;
  matchSeed?: number | undefined;
  round: number;
  rounds: number;
}

/** Timed, connected, and paired-controller rooms never substitute the main launch control. */
export function vacationRound(room: VacationRoom, solo: boolean, paired: boolean): boolean {
  if (!solo || paired || room.turnSeconds || room.turnEndsAt || room.matchSeed === undefined)
    return false;
  const selection = hashSeed("sling-vacation:" + String(room.matchSeed));
  return selection % 16 === 0 && Math.floor(selection / 16) % room.rounds === room.round;
}
