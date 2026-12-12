/** Select global or local standings for the round reveal. */
import type { RoomState, RoomPlayer } from "./room";
import { ResultsPodium } from "./ResultsPodium";
import { RoomSabotage, SabotageCredit } from "./RoomSabotageUi";
import type { SabotageCommand } from "./roomSabotage";
import { podiumRaid } from "./robinHoodRaid";
import { RobinHoodStandings } from "./RobinHoodStandings";
import { RoundStandings } from "./RoundStandings";
import { GlobalRoundStandings } from "./GlobalRoundStandings";
import { useMatchAudience } from "./matchAudience";
import { roomPodium } from "./podiumResults";
import type { RoundGlobeShot } from "./roundGlobe";
import { podiumPillowAllowed } from "./sponsors/podium/podiumPillowPolicy";

export function RoundStandingPanel({
  state,
  me,
  onSettled,
  shots,
  onSabotage,
}: {
  state: RoomState;
  me: RoomPlayer | undefined;
  shots: readonly RoundGlobeShot[] | undefined;
  onSettled: () => void;
  onSabotage?: ((command: SabotageCommand) => void) | undefined;
}): React.JSX.Element {
  const audience = useMatchAudience(state.code);
  if (audience)
    return (
      <GlobalRoundStandings
        state={state}
        audience={audience}
        onSettled={onSettled}
        localId={me?.id}
      />
    );
  const podium = roomPodium(state);
  return (
    <div className="round-merged-standings">
      <div className="round-scores-podium">
        <ResultsPodium
          {...podium}
          hideRows
          localId={me?.id}
          onSettled={onSettled}
          robinHood={podiumRaid(state, true, state.round)}
          pillowFight={podiumPillowAllowed(
            [state.code, state.matchSeed ?? 0, state.matchSerial ?? 0].join(":"),
            state.round,
            state.rounds,
          )}
        />
      </div>
      <RobinHoodStandings state={state} localId={me?.id} liveRound />
      <SabotageCredit state={state} target={me?.id} />
      <LocalSabotagePicker state={state} me={me} onSend={onSabotage} />
      <RoundStandings entries={podium.after} localId={me?.id} shots={shots} />
    </div>
  );
}

function LocalSabotagePicker({
  state,
  me,
  onSend,
}: {
  state: RoomState;
  me: RoomPlayer | undefined;
  onSend: ((command: SabotageCommand) => void) | undefined;
}) {
  return onSend && me ? <RoomSabotage state={state} me={me} onSend={onSend} /> : null;
}
