/** Recreate a committed shot in the original aiming stage with fixed world-space rays. */
import { lazy, Suspense, useMemo } from "react";
import type { GeoPoint, PhysicalResult } from "@gopher/engine";
import { useCameraFeed } from "./useCameraFeed";
import type { AimSceneSnapshot } from "./RoomRound";
import type { ShotCommand } from "./room";
import { aimDirection, previewMeters } from "./aimTrajectory";
import { roundScenery } from "./roundAimPlan";
import { idealDigDirection } from "./shotFacts";
import { RoundExpandButton, useRoundViewFullscreen } from "./roundViewFullscreen";
import type { IdealLaunch } from "./useIdealLaunch";
import { DigBeamComparison } from "./DigBeamComparison";

const GopherScene = lazy(() => import("./gopher/GopherScene"));

interface ReplayProps {
  launch: ShotCommand;
  origin: GeoPoint;
  target: GeoPoint;
  raw: PhysicalResult;
  idealLaunch?: IdealLaunch | undefined;
  snapshot?: AimSceneSnapshot | undefined;
  heading?: number | undefined;
  costume?: string | undefined;
  round: number;
  onExpanded?: ((expanded: boolean) => void) | undefined;
}

function useShotBeams({ raw, launch, target, idealLaunch }: ReplayProps) {
  const { start, mode } = raw;
  const elevation = launch.elevationDeg;
  const azimuth = launch.azimuthDeg;
  const referenceHeading = idealLaunch?.heading;
  const referenceElevation = idealLaunch?.elevation;
  return useMemo(() => {
    const dig = mode === "tunnel";
    const actual = aimDirection(previewMeters, elevation, false);
    const ideal = dig ? idealDigDirection(start, target) : undefined;
    const bestElevation = ideal?.elevationDeg ?? referenceElevation;
    const bestHeading = ideal?.azimuthDeg ?? referenceHeading;
    const best =
      bestElevation === undefined ? undefined : aimDirection(previewMeters, bestElevation, false);
    return {
      actual,
      ideal:
        best && bestHeading !== undefined
          ? { ...best, headingOffset: bestHeading - azimuth }
          : undefined,
    };
  }, [start, mode, target, elevation, azimuth, referenceHeading, referenceElevation]);
}

export function ShotAimReplay(props: ReplayProps): React.JSX.Element {
  const stream = useCameraFeed(props.snapshot?.camera === true);
  const beams = useShotBeams(props);
  const { frame, full, toggle } = useRoundViewFullscreen(props.onExpanded);
  const expandLabel = full ? "Exit full screen" : "Full screen";
  return (
    <div className="dig-replay-frame round-expandable" data-expanded={full} ref={frame}>
      <DigBeamComparison
        {...props}
        control={<RoundExpandButton full={full} label={expandLabel} onClick={toggle} />}
        scene={<AimReplayScene replay={props} stream={stream} beams={beams} full={full} />}
      />
    </div>
  );
}

function AimReplayScene({
  replay,
  stream,
  beams,
  full,
}: {
  replay: ReplayProps;
  stream: MediaStream | undefined;
  beams: ReturnType<typeof useShotBeams>;
  full: boolean;
}): React.JSX.Element {
  const { launch, origin, snapshot, heading, round, costume, raw } = replay;
  const dig = raw.mode === "tunnel";
  const power = dig ? (snapshot?.power ?? launch.power) : launch.power;
  const cameraHeading = snapshot?.phone ? (heading ?? launch.azimuthDeg) : undefined;
  return (
    <div
      className="dig-replay-scene"
      aria-label={dig ? "Locked aiming scene with both dig beams" : "Locked launch aiming scene"}
      data-background={stream ? "camera" : "panorama"}
    >
      <Suspense fallback={null}>
        <GopherScene
          origin={origin}
          launcher={launch.launcherId}
          costume={costume ?? "classic"}
          scenery={roundScenery(round)}
          elevation={launch.elevationDeg}
          power={power}
          holding={false}
          presentation={undefined}
          cameraStream={stream}
          cameraBacked={Boolean(stream)}
          worldHeading={launch.azimuthDeg}
          cameraHeading={cameraHeading}
          compass={{ bearing: launch.azimuthDeg, elevation: launch.elevationDeg }}
          aimArc={beams.actual}
          idealAim={beams.ideal}
          inlineDigPreview={!full}
        />
      </Suspense>
    </div>
  );
}
