/** Show the shared aim screen only for active players who have not shot. */
import { defaultCompassRules } from "./compassPolicy";
import { RoundAim } from "./RoundAim";
import type { RoomRoundProps } from "./RoomRound";
import { WaitingRoster, ContinueEarly } from "./RoomWaiting";

export function RoomAimControls(props: RoomRoundProps): React.JSX.Element | null {
  if (props.state.phase !== "aim") return null;
  if (props.me?.spectator || props.myShotSent) {
    return (
      <>
        <p className="muted">
          {props.myShotSent ? "Shot launched. Waiting for the others…" : "Watching this round."}
        </p>
        <WaitingRoster state={props.state} />
        <ContinueEarly {...props} />
      </>
    );
  }
  return (
    <RoundAim
      key={props.state.round}
      {...props}
      round={props.state.round}
      rounds={props.state.rounds}
      costumeId={props.me?.costumeId}
      compassRules={props.state.compassRules ?? defaultCompassRules}
    />
  );
}
