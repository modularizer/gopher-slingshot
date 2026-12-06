/** Remember a player's unsent aim for the current room round across reloads. */
import { tabStorage } from "./tabStorage";
import { useEffect, useRef, useState } from "react";
import { isRecord, readSnapshot, writeSnapshot } from "./sessionSnapshot";

export interface RoomAimResume {
  round: number;
  launcherId: string | undefined;
  heading: number;
  elevation: number;
  power: number;
  locked?: boolean | undefined;
  personalOrigin: string | undefined;
}

const maxAgeMs = 12 * 60 * 60 * 1000;
const keyFor = (code: string, id: string): string => "gopher-room-aim:" + code + ":" + id;
const optionalText = (value: unknown): boolean => value === undefined || typeof value === "string";

function validAim(value: unknown): value is RoomAimResume {
  return (
    isRecord(value) &&
    Number.isInteger(value.round) &&
    typeof value.heading === "number" &&
    typeof value.elevation === "number" &&
    typeof value.power === "number" &&
    (value.locked === undefined || typeof value.locked === "boolean") &&
    optionalText(value.launcherId) &&
    optionalText(value.personalOrigin)
  );
}

const fresh: RoomAimResume = {
  round: -1,
  launcherId: undefined,
  heading: 0,
  elevation: 12,
  power: 0,
  personalOrigin: undefined,
};

/** The saved aim for this room, or neutral defaults that match no round. */
export function useRoomAimResume(code: string, id: string): RoomAimResume {
  const [saved] = useState(
    () => readSnapshot(tabStorage, keyFor(code, id), maxAgeMs, validAim) ?? fresh,
  );
  return saved;
}

export function useSaveRoomAim(
  code: string,
  id: string,
  state: { round: number } | null,
  aim: Omit<RoomAimResume, "round">,
): void {
  const round = state?.round;
  const { launcherId, heading, elevation, power, locked, personalOrigin } = aim;
  useEffect(() => {
    if (round === undefined) return;
    writeSnapshot(tabStorage, keyFor(code, id), {
      round,
      launcherId,
      heading,
      elevation,
      power,
      locked,
      personalOrigin,
    });
  }, [code, id, round, launcherId, heading, elevation, power, locked, personalOrigin]);
}

export function playerLaunchOrigin(
  state: { allowPlayerOrigins?: boolean },
  id?: string,
): { originId?: string } {
  return state.allowPlayerOrigins && id ? { originId: id } : {};
}

export function useRoomPull(state: { phase: string; round: number } | null, resume: RoomAimResume) {
  const [power, setPower] = useState(resume.power);
  const phase = state?.phase;
  const round = state?.round;
  const resumedRound = useRef(resume.round);
  useEffect(() => {
    if (phase !== "aim") return;
    if (round === resumedRound.current) resumedRound.current = -1;
    else setPower(0);
  }, [phase, round]);
  return [power, setPower] as const;
}
