/** Share the finished match as a recap link, when its shots are all from bundled places. */
import type { ScoringRule } from "@gopher/engine";
import { useContext, useState, type ReactNode } from "react";
import type { DailyCourseKey } from "./lobbyCourse";
import { DailyContext } from "./dailyContext";
import { playsDaily } from "./dailyCourse";
import type { ArchivedShot } from "./matchHistory";
import { recapFromShots, recapPath } from "./recapLink";

export function RecapShare({
  name,
  tolerance,
  rounds,
  shots,
  selectedDaily,
  scoringRule,
  buttonContent,
}: {
  name: string;
  tolerance: number;
  rounds: number;
  shots: readonly ArchivedShot[];
  selectedDaily?: DailyCourseKey | undefined;
  scoringRule?: ScoringRule | undefined;
  buttonContent?: ReactNode;
}): React.JSX.Element | null {
  const fromAddress = useContext(DailyContext);
  const claimed = selectedDaily ?? fromAddress;
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const plain = recapFromShots({ name, tolerance, rounds, shots, scoringRule });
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
        className="secondary"
        aria-label={label}
        title={label}
        onClick={() => void copy()}
      >
        {buttonContent ?? label}
      </button>
      <span role="status" className="muted">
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
