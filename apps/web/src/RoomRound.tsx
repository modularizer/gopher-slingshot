/** Casual multiplayer shot controls, early reveal and visual result summary. */
import { lazy, Suspense, useState } from "react";
import type { AimCalibrator } from "./aimCalibrator";
import type { Place } from "./locations";
import type { RoomPlayer, RoomState } from "./room";
import { TurnCountdown } from "./TurnCountdown";
import { useTurnExpired } from "./useTurnDeadline";
import { RoomAimControls } from "./RoomAimControls";
const RoomResults = lazy(() => import("./RoomResults"));

export interface RoomRoundProps {
  state: RoomState;
  origin: Place;
  target: Place;
  me: RoomPlayer | undefined;
  myShotSent: boolean;
  launcherId: string;
  heading: number;
  elevation: number;
  power: number;
  planning: boolean;
  planningMessage: string;
  motionEnabled: boolean;
  motionTracking: boolean;
  motionMessage: string;
  calibrator: AimCalibrator;
  showResults: boolean;
  onLauncher: (id: string) => void;
  onHeading: (heading: number) => void;
  onElevation: (elevation: number) => void;
  onPower: (power: number) => void;
  onFire: (power: number) => void;
  onMotion: () => void;
  onMotionOff: () => void;
  phoneManual: boolean;
  /** The round starts from this player's own position, so the camera may show behind it. */
  ownLocation: boolean;
  personalOrigin?: string | undefined;
  onReveal: () => void;
  onNextRound: () => void;
  onReviewReady: (ready: boolean) => void;
}
export function RoomRound(props: RoomRoundProps): React.JSX.Element {
  const { state } = props;
  const aiming = state.phase === "aim";
  const [reviewedRound, setReviewedRound] = useState<number>();
  const expired = useTurnExpired(aiming ? state.turnEndsAt : null);
  const showSummary = showRoundSummary(props, aiming, expired);
  return (
    <>
      {aiming && <TurnCountdown deadline={state.turnEndsAt} seconds={state.turnSeconds} />}
      {showSummary && (
        <p>
          Round {state.round + 1}/{state.rounds} · {props.origin.name}
          {props.origin.locale && (
            <small className="place-locale"> ({props.origin.locale})</small>
          )}{" "}
          → <strong>{props.target.name}</strong>
          {props.target.locale && <small className="place-locale"> {props.target.locale}</small>}
        </p>
      )}
      {expired && <p role="status">Time’s up. Unfired shots score zero.</p>}
      <RoomAimControls {...props} expired={expired} reviewSettled={reviewedRound === state.round} />
      {!aiming && props.showResults && (
        <Suspense fallback={<p role="status">Opening round results…</p>}>
          <RoomResults
            key={state.round}
            {...props}
            onReviewReady={(ready) => {
              setReviewedRound(ready ? state.round : undefined);
              props.onReviewReady(ready);
            }}
          />
        </Suspense>
      )}
    </>
  );
}

function showRoundSummary(
  { me, myShotSent }: RoomRoundProps,
  aiming: boolean,
  expired: boolean,
): boolean {
  return aiming && (expired || Boolean(me?.spectator) || myShotSent);
}
