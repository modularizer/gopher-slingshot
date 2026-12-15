/** Share the finished match as a recap link, when its shots are all from bundled places. */
import type { ScoringRule } from "@gopher/engine";
import { useContext, useState } from "react";
import type { DailyCourseKey } from "./lobbyCourse";
import { DailyContext } from "./dailyContext";
import { playsDaily } from "./dailyCourse";
import type { ArchivedShot } from "./matchHistory";
import { recapFromShots, recapPath } from "./recapLink";
import { ShareIcon } from "./ShareIcon";

export function RecapShare({
  name,
  tolerance,
  rounds,
  shots,
  selectedDaily,
  scoringRule,
  officialTotal,
}: {
  name: string;
  tolerance: number;
  rounds: number;
  shots: readonly ArchivedShot[];
  selectedDaily?: DailyCourseKey | undefined;
  scoringRule?: ScoringRule | undefined;
  officialTotal?: number | undefined;
}): React.JSX.Element | null {
  const fromAddress = useContext(DailyContext);
  const claimed = selectedDaily ?? fromAddress;
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const plain = recapFromShots({ name, tolerance, rounds, shots, scoringRule, officialTotal });
  if (!plain) return null;
  const daily = claimed && playsDaily(claimed, plain.shots) ? claimed : undefined;
  const link = new URL(
    recapPath(import.meta.env.BASE_URL, { ...plain, ...(daily && { daily }) }),
    window.location.origin,
  ).href;
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch {
      setState("failed");
    }
  }
  const label = daily ? "Copy daily recap link" : "Copy recap link";
  return (
    <>
      <button
        type="button"
        className="secondary recap-copy-button"
        aria-label={label}
        title={label}
        onClick={() => void copy()}
      >
        <ShareIcon icon={state === "copied" ? "done" : "link"} />
      </button>
      <span role="status" className="recap-copy-announcement">
        {state === "copied" && "Recap link copied."}
      </span>
      {state === "failed" && (
        <p className="room-copy-fallback">
          Copy manually: <code>{link}</code>
        </p>
      )}
    </>
  );
}
