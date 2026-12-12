/** Shared course-pack readiness. A receipt never contains pack bytes or a URL. */
import { parsePublicRoom } from "./publicLobby";
import type { RoomState } from "./room";

export interface CourseRequirement {
  hash: string;
  packId: string;
  courseId: string;
  title: string;
  preset?: true;
}
export interface CourseReceipt {
  hash: string;
  accepted: boolean;
}

export function coursePackReady(state: RoomState): boolean {
  if (!state.courseRequirement) return true;
  return state.players
    .filter((p) => !p.spectator)
    .every((p) => state.courseReceipts?.[p.id] === true);
}

export function canStartWithCoursePack(state: RoomState): boolean {
  if (!state.courseRequirement) return true;
  const prepared = state.coursePrepared;
  return (
    coursePackReady(state) &&
    prepared?.modeId === state.modeId &&
    prepared.originId === state.originId &&
    prepared.rounds === state.rounds
  );
}

export function setCourseRequirement(
  state: RoomState,
  actor: string,
  required: CourseRequirement | null,
): RoomState {
  if (state.phase !== "lobby" || actor !== state.hostId || parsePublicRoom(state.code))
    return state;
  const next = { ...state, revision: state.revision + 1 };
  delete next.coursePrepared;
  if (required) {
    next.courseRequirement = required;
    next.courseReceipts = { [actor]: true };
  } else {
    delete next.courseRequirement;
    delete next.courseReceipts;
  }
  return next;
}

export function noteCourseReceipt(
  state: RoomState,
  actor: string,
  receipt: CourseReceipt,
): RoomState {
  if (state.phase !== "lobby" || state.courseRequirement?.hash !== receipt.hash) return state;
  if (!state.players.some((p) => p.id === actor && !p.spectator)) return state;
  return {
    ...state,
    revision: state.revision + 1,
    courseReceipts: { ...state.courseReceipts, [actor]: receipt.accepted },
  };
}

export function sealCourse(state: RoomState, actor: string, hash: string): RoomState {
  if (
    state.phase !== "lobby" ||
    actor !== state.hostId ||
    state.courseRequirement?.hash !== hash ||
    !coursePackReady(state)
  )
    return state;
  return {
    ...state,
    revision: state.revision + 1,
    coursePrepared: { modeId: state.modeId, originId: state.originId, rounds: state.rounds },
  };
}

export function roomMayStart(state: RoomState): boolean {
  return (
    state.phase === "lobby" &&
    !parsePublicRoom(state.code) &&
    canStartWithCoursePack(state) &&
    state.players.some((p) => !p.spectator)
  );
}

export function sameCourseRequirement(
  a: CourseRequirement | undefined,
  b: CourseRequirement,
): boolean {
  return (
    !!a &&
    a.hash === b.hash &&
    a.courseId === b.courseId &&
    a.packId === b.packId &&
    a.preset === b.preset
  );
}
