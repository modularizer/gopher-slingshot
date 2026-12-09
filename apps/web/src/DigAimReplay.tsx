/** Recreate a committed dig in the original aiming stage, with a second fixed world-space ray. */
import { lazy, Suspense, useMemo } from "react";
import type { GeoPoint, PhysicalResult } from "@gopher/engine";
import { useCameraFeed } from "./useCameraFeed";
import type { DigSceneSnapshot } from "./RoomRound";
import type { ShotCommand } from "./room";
import { aimDirection } from "./aimTrajectory";
import { roundScenery } from "./roundAimPlan";
import { idealDigDirection } from "./shotFacts";
import { RoundExpandButton, useRoundViewFullscreen } from "./roundViewFullscreen";
import { DigBeamComparison } from "./DigBeamComparison";

const GopherScene = lazy(() => import("./gopher/GopherScene"));

interface ReplayProps {
  launch: ShotCommand;
  origin: GeoPoint;
  target: GeoPoint;
  raw: PhysicalResult;
  snapshot?: DigSceneSnapshot | undefined;
  heading?: number | undefined;
  costume?: string | undefined;
  round: number;
  onExpanded?: ((expanded: boolean) => void) | undefined;
}

function useDigBeams({ raw, launch, target }: ReplayProps) {
  const start = raw.start;
  const elevation = launch.elevationDeg;
  const azimuth = launch.azimuthDeg;
  return useMemo(() => {
    const actual = aimDirection(0, elevation, false);
    const ideal = idealDigDirection(start, target);
    const best = aimDirection(0, ideal.elevationDeg, false);
    return { actual, ideal: best && { ...best, headingOffset: ideal.azimuthDeg - azimuth } };
  }, [start, target, elevation, azimuth]);
}

export function DigAimReplay(props: ReplayProps): React.JSX.Element {
  const { launch, origin, snapshot, heading, round, costume } = props;
  const stream = useCameraFeed(snapshot?.camera === true);
  const beams = useDigBeams(props);
  const { frame, full, toggle } = useRoundViewFullscreen(props.onExpanded);
  const expandLabel = full ? "Exit full screen" : "Full screen";
  return (
    <div className="dig-replay-frame round-expandable" data-expanded={full} ref={frame}>
      <DigBeamComparison
        {...props}
        control={<RoundExpandButton full={full} label={expandLabel} onClick={toggle} />}
        scene={
          <div
            className="dig-replay-scene"
            aria-label="Locked aiming scene with both dig beams"
            data-background={stream ? "camera" : "panorama"}
          >
            <Suspense fallback={null}>
              <GopherScene
                origin={origin}
                launcher={launch.launcherId}
                costume={costume ?? "classic"}
                scenery={roundScenery(round)}
                elevation={launch.elevationDeg}
                power={snapshot?.power ?? launch.power}
                holding={false}
                presentation={undefined}
                cameraStream={stream}
                cameraBacked={Boolean(stream)}
                worldHeading={launch.azimuthDeg}
                cameraHeading={snapshot?.phone ? (heading ?? launch.azimuthDeg) : undefined}
                compass={{ bearing: launch.azimuthDeg, elevation: launch.elevationDeg }}
                aimArc={beams.actual}
                idealDig={beams.ideal}
                inlineDigPreview={!full}
              />
            </Suspense>
          </div>
        }
      />
    </div>
  );
}
