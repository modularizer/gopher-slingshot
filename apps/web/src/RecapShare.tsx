/** Share the finished match as a recap link, when its shots are all from bundled places. */
import { ChallengeShare } from "./challenge/ChallengeShare";
import type { ShotChallenge } from "./challenge/shotChallenge";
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
  challenge,
  finalShot,
}: {
  name: string;
  tolerance: number;
  rounds: number;
  shots: readonly ArchivedShot[];
  selectedDaily?: DailyCourseKey | undefined;
  scoringRule?: ScoringRule | undefined;
  officialTotal?: number | undefined;
  challenge?: ShotChallenge | undefined;
  finalShot?: ShotChallenge | undefined;
}): React.JSX.Element | null {
  const fromAddress = useContext(DailyContext);
  const claimed = selectedDaily ?? fromAddress;
  const plain = recapFromShots({ name, tolerance, rounds, shots, scoringRule, officialTotal });

  const daily = plain && claimed && playsDaily(claimed, plain.shots) ? claimed : undefined;
  const link = plain
    ? new URL(
        recapPath(import.meta.env.BASE_URL, { ...plain, ...(daily && { daily }) }),
        window.location.origin,
      ).href
    : undefined;
  if (challenge)
    return <ChallengeShare challenge={challenge} finalShot={finalShot} recapUrl={link} />;
  return link ? <CopyRecap link={link} daily={Boolean(daily)} /> : null;
}

function CopyRecap({ link, daily }: { link: string; daily: boolean }): React.JSX.Element {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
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
