/** The finished match remains in place while each player explores their own shots. */
import { lazy, Suspense, useEffect, useState } from "react";
import type { MatchGlobeShot } from "./MatchGlobe";
import { rebuildArchivedShot } from "./matchReplay";
import type { ArchivedShot } from "./matchHistory";

const Globe = lazy(() => import("./MatchGlobe"));
const empty: readonly ArchivedShot[] = [];

export function FinalMatchGlobe({
  shots,
  archive = empty,
  playerColor,
}: {
  shots?: readonly MatchGlobeShot[] | undefined;
  archive?: readonly ArchivedShot[] | undefined;
  playerColor?: string | undefined;
}): React.JSX.Element | null {
  const [rebuilt, setRebuilt] = useState<MatchGlobeShot[] | null>(null);
  useEffect(() => {
    if (shots || !archive.length) return;
    const pending = [...archive];
    const rebuilt: MatchGlobeShot[] = [];
    let task: number;
    function step(): void {
      const entry = pending.shift();
      if (!entry) {
        setRebuilt(rebuilt);
        return;
      }
      const shot = rebuildArchivedShot(entry);
      if (shot) rebuilt.push(playerColor ? { ...shot, color: playerColor } : shot);
      task = window.setTimeout(step, 0);
    }
    task = window.setTimeout(step, 0);
    return () => {
      window.clearTimeout(task);
    };
  }, [shots, archive, playerColor]);
  if (!shots?.length && !archive.length) return null;
  const ready = shots ?? rebuilt;
  return (
    <section className="final-globe" aria-label="All your rounds on the globe">
      {ready ? (
        <Suspense fallback={<p role="status">Opening your globe…</p>}>
          <Globe shots={ready} />
        </Suspense>
      ) : (
        <p role="status">Plotting your shots…</p>
      )}
    </section>
  );
}
