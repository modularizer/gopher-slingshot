/** Inline standings receipt; the gag cannot delay or modify gameplay. */
import type { RoomState } from "./room";
import { robinHoodDelta, type RobinHoodRaid } from "./robinHoodRaid";
import "./robinHoodStandings.css";

function RaidReceipt({
  raid,
  state,
  localId,
}: {
  raid: RobinHoodRaid;
  state: RoomState;
  localId: string | undefined;
}) {
  const leader = state.players.find((p) => p.id === raid.donor)?.name ?? "The leader";
  const donor = localId === raid.donor ? "You" : leader;
  const own = localId ? robinHoodDelta(raid, localId) : 0;
  const point = raid.each === 1 ? "point" : "points";
  const taken = raid.recipients.length * raid.each;
  return (
    <div className="robin-hood-receipt">
      <div>
        <strong>Robin Hood was here.</strong>
        <p>
          {donor} −{taken} · Everyone else +{raid.each} {point}
        </p>
      </div>
      {own > 0 ? (
        <b className="robin-hood-gain" aria-label={`You gained ${own.toString()} ${point}`}>
          +{own}
        </b>
      ) : null}
    </div>
  );
}

export function RobinHoodStandings({
  state,
  localId,
  liveRound = false,
}: {
  state: RoomState;
  localId: string | undefined;
  liveRound?: boolean;
}): React.JSX.Element | null {
  const raid = state.robinHoodRaid;
  if (!raid || (liveRound && raid.round !== state.round)) return null;
  return (
    <aside className="robin-hood-card" aria-label="Robin Hood’s raid">
      <RaidReceipt raid={raid} state={state} localId={localId} />
    </aside>
  );
}
