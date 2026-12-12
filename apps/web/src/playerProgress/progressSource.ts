/** Read the local journal and recompute today's rating without rewriting historical shots. */
import { readShotRows } from "./historyDb";
import { measureShot } from "./measure";
import { readSnapshot } from "./readSnapshot";
import { playerProgress } from "./summarize";

function parse(payload: string): unknown {
  try {
    return JSON.parse(payload);
  } catch {
    return undefined;
  }
}

/** Each input comes from local storage, never from a network peer. */
export async function loadProgress(): Promise<ReturnType<typeof playerProgress>> {
  const journal = await readShotRows();
  return calculateProgress(journal);
}

export function calculateProgress(journal: ReadonlyMap<string, string>) {
  const shots = [...journal.values()].flatMap((value) => {
    const snapshot = readSnapshot(parse(value));
    return snapshot ? [measureShot(snapshot)] : [];
  });
  return playerProgress(shots);
}
