/** The room host applies the exact accepted pack's normal course config before starting. */
import type { RefObject } from "react";
import type { RoomConnection } from "../roomConnection";
import type { RoomState } from "../room";
import { parsePublicRoom } from "../publicLobby";
import { coursePackReady, sameCourseRequirement } from "../roomPackRequirement";
import { courseConfiguration, packCourseRoom, presetConfiguration } from "./geoCourse";
import { packEnabled, savedPacks } from "./library";
import { readPackFile } from "./readPack";

async function startAcceptedCourse(
  state: RoomState,
  host: string,
  connection: RefObject<RoomConnection | null>,
  seed: () => number | undefined,
): Promise<void> {
  const required = state.courseRequirement;
  if (!required || !eligible(state, host)) return;
  const conn = connection.current;
  const bundle = await savedBundle(required.hash);
  if (!conn || conn !== connection.current) return;
  const live = conn.currentState();
  if (!live || !eligible(live, host) || !sameCourseRequirement(live.courseRequirement, required))
    return;
  const configuration = required.preset
    ? presetConfiguration(bundle.members, required.packId)
    : courseConfiguration(bundle.members, required.packId, required.courseId);
  if (!configuration) throw Error("The required course is not in the pack.");
  conn.settings(packCourseRoom(live, configuration));
  conn.send({ kind: "ready", ready: false, sealCourse: required.hash });
  conn.start(false, seed());
}

function eligible(state: RoomState, host: string): boolean {
  return state.phase === "lobby" && state.hostId === host && coursePackReady(state);
}
async function savedBundle(hash: string) {
  const file = (await savedPacks()).find((pack) => pack.hash === hash && packEnabled(pack))?.file;
  if (!file) throw Error("The required pack is missing on the host.");
  const bundle = await readPackFile(file);
  if (bundle.fingerprint !== hash) throw Error("The saved course pack changed.");
  return bundle;
}
export function startLobbyGame(
  state: RoomState,
  id: string,
  connection: RefObject<RoomConnection | null>,
  takeSeed: () => number | undefined,
  report: (message: string) => void,
): void {
  if (state.courseRequirement) {
    void startAcceptedCourse(state, id, connection, takeSeed).catch(() => {
      report("Could not start this course. Check that the pack is still saved.");
    });
    return;
  }
  const pub = Boolean(parsePublicRoom(state.code));
  connection.current?.start(pub, pub ? undefined : takeSeed());
}
