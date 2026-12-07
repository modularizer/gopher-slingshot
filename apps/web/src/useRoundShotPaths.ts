/** Builds every player's shot path for a round off the main thread, one shot per tick. */
import { useEffect, useMemo, useState } from "react";
import {
  buildRoundGlobeShot,
  markLocalRoundShot,
  roundGlobeInputs,
  type RoundGlobeShot,
} from "./roundGlobe";
import type { RoomState } from "./room";
import type { Place } from "./locations";

export function useRoundShotPaths(state: RoomState, target: Place, localId: string | undefined) {
  const [inputs] = useState(() => roundGlobeInputs(state, target));
  const [shots, setShots] = useState<RoundGlobeShot[]>();
  useEffect(() => {
    const rows: RoundGlobeShot[] = [];
    let work: number;
    function prepare(): void {
      const next = inputs[rows.length];
      if (!next) {
        setShots(rows);
        return;
      }
      rows.push(buildRoundGlobeShot(next));
      work = window.setTimeout(prepare, 0);
    }
    work = window.setTimeout(prepare, 0);
    return () => {
      window.clearTimeout(work);
    };
  }, [inputs]);
  return useMemo(() => markLocalRoundShot(shots, localId), [shots, localId]);
}
