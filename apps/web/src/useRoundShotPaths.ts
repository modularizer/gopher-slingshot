/** Builds every player's shot path for a round off the main thread, one shot per tick. */
import { usesLandingOverview } from "./globeOverview";
import { useEffect, useMemo, useState } from "react";
import {
  buildRoundGlobeShot,
  buildRoundLanding,
  markLocalRoundShot,
  roundGlobeInputs,
  type RoundGlobeShot,
} from "./roundGlobe";
import type { RoomState } from "./room";
import type { Place } from "./locations";

export function useRoundShotPaths(state: RoomState, target: Place, localId: string | undefined) {
  const [inputs] = useState(() => roundGlobeInputs(state, target, localId));
  const overview = usesLandingOverview(
    inputs.filter(({ launch }) => launch !== undefined).map(({ playerId }) => playerId),
  );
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
      rows.push(
        overview && next.playerId !== localId ? buildRoundLanding(next) : buildRoundGlobeShot(next),
      );
      work = window.setTimeout(prepare, 0);
    }
    work = window.setTimeout(prepare, 0);
    return () => {
      window.clearTimeout(work);
    };
  }, [inputs, localId, overview]);
  return { overview, shots: useMemo(() => markLocalRoundShot(shots, localId), [shots, localId]) };
}
