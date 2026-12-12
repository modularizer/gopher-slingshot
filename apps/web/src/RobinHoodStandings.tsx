/** Inline standings receipt; the gag cannot delay or modify gameplay. */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { RoomState } from "./room";
import { robinHoodDelta, type RobinHoodRaid } from "./robinHoodRaid";
import { allowOptionalGag } from "./sponsors/gagBudget";
import "./robinHoodStandings.css";

const Sherwood = lazy(() => import("./gopher/RobinHoodScene"));

function canAnimate(): boolean {
  return allowOptionalGag(matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function useRaidVignette(requested: boolean) {
  const card = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!requested || !card.current || !canAnimate()) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setVisible(true);
        observer.disconnect();
      },
      { threshold: 0.15 },
    );
    observer.observe(card.current);
    return () => {
      observer.disconnect();
    };
  }, [requested]);
  return {
    card,
    scene:
      visible && !failed ? (
        <Suspense fallback={null}>
          <Sherwood
            onUnavailable={() => {
              setFailed(true);
            }}
          />
        </Suspense>
      ) : null,
  };
}

function RaidReceipt({
  raid,
  state,
  localId,
  replay,
}: {
  raid: RobinHoodRaid;
  state: RoomState;
  localId: string | undefined;
  replay: (() => void) | undefined;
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
      {replay && (
        <button type="button" className="secondary" onClick={replay}>
          Watch raid
        </button>
      )}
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
  return <RaidCard raid={raid} state={state} localId={localId} liveRound={liveRound} />;
}

function RaidCard({
  raid,
  state,
  localId,
  liveRound,
}: {
  raid: RobinHoodRaid;
  state: RoomState;
  localId: string | undefined;
  liveRound: boolean;
}) {
  const [request, setRequest] = useState(liveRound);
  const { card, scene } = useRaidVignette(request);
  return (
    <aside className="robin-hood-card" aria-label="Robin Hood’s raid" ref={card}>
      {scene}
      <RaidReceipt
        raid={raid}
        state={state}
        localId={localId}
        replay={
          !request && canAnimate()
            ? () => {
                setRequest(true);
              }
            : undefined
        }
      />
    </aside>
  );
}
