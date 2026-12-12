/** Incremental display groups let a big match fill in while preserving globe interaction. */
import type { MatchGlobeShot } from "./matchGlobeScene";

interface Visibility {
  playerId: string | undefined;
  local?: boolean | undefined;
  group: { visible: boolean };
}

export function sharedGlobeTracks<T extends Visibility>(
  records: MatchGlobeShot[],
  art: T[],
  addShot: (shot: MatchGlobeShot) => T,
  addTarget: (target: MatchGlobeShot["target"]) => void,
  focus: (shot: MatchGlobeShot) => void,
  wake: () => void,
  keepContext = false,
) {
  const targets = new Set<string>();
  let selected: string | undefined;
  let framed: string | undefined;

  function focusPlayerIfReady(): void {
    if (!selected || framed === selected) return;
    const picked = records.find((shot) => shot.playerId === selected);
    if (!picked) return;
    framed = selected;
    focus(picked);
  }

  function visible(entry: Visibility): boolean {
    return (
      keepContext || entry.local === true || selected === undefined || entry.playerId === selected
    );
  }

  return {
    filterPlayer(playerId: string | undefined): void {
      selected = playerId;
      if (!selected) framed = undefined;
      for (const entry of art) entry.group.visible = visible(entry);
      focusPlayerIfReady();
      wake();
    },
    append(batch: readonly MatchGlobeShot[]): void {
      if (batch.length === 0) return;
      if (!records.length && !selected) {
        const first = batch.find((shot) => shot.local) ?? batch[0];
        if (first) focus(first);
      }
      for (const shot of batch) {
        records.push(shot);
        const entry = addShot(shot);
        entry.group.visible = visible(entry);
        art.push(entry);
        const key = JSON.stringify([shot.target.latitudeDeg, shot.target.longitudeDeg]);
        if (!targets.has(key)) {
          addTarget(shot.target);
          targets.add(key);
        }
      }
      focusPlayerIfReady();
      wake();
    },
  };
}
