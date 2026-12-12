/** The joke replaces presentation only; RoomResults already has the genuine shot. */
import { lazy, Suspense, type ReactNode } from "react";
import type { RoomReviewProps } from "./RoomResults";
import { SabotageCredit } from "./RoomSabotageUi";
import { LaunchPreview } from "./gopher/LaunchPreview";
import type { useRoomReplay } from "./useRoomReplay";
import type { LaunchPresentation } from "./gopher/launchPresentation";
import "./gooseShotReceipt.css";

const Inspector = lazy(() => import("./gopher/GooseInspector"));

function SabotagedReplay({
  firstGoose,
  busy,
  film,
  costumeId,
  onResult,
  children,
}: {
  firstGoose: boolean;
  busy: boolean;
  film: LaunchPresentation;
  costumeId: string | undefined;
  onResult: () => void;
  children: ReactNode;
}): React.JSX.Element | null {
  if (!firstGoose) return <>{children}</>;
  if (!busy) return null;
  return (
    <Suspense
      fallback={
        <div className="sabotage-loading">
          <p role="status">Opening inspection replay…</p>
          <button className="secondary" type="button" onClick={onResult}>
            Skip to results
          </button>
        </div>
      }
    >
      <Inspector
        costumeId={costumeId}
        launcherId={film.launcher}
        scenery={film.scenery}
        power={film.power}
        elevation={film.elevation}
        onResult={onResult}
      />
    </Suspense>
  );
}

function RecordedGooseShot({
  state,
  me,
  showing,
}: RoomReviewProps & { showing: boolean }): React.JSX.Element | null {
  if (!showing) return null;
  const recorded = state.results.find(({ playerId }) => playerId === me?.id);
  if (!recorded || recorded.status === "no-shot") return null;
  return (
    <div className="goose-shot-receipt" role="status">
      <span>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="m3.2 8.2 3 3 6.5-6.7" />
        </svg>
        Real shot recorded
      </span>
      <strong>{recorded.score.toLocaleString()} pts</strong>
    </div>
  );
}

export function RoomReplayTheater({
  props,
  flow,
  film,
  roundLabel,
  goose,
  rememberCameo,
}: {
  props: RoomReviewProps;
  flow: {
    phase: string;
    manualReplay: number;
    replayAgain: () => void;
    completeReplay: () => void;
  };
  film: ReturnType<typeof useRoomReplay>["replay"];
  roundLabel: ReactNode;
  goose: boolean;
  rememberCameo: ReturnType<typeof useRoomReplay>["rememberCameo"];
}) {
  const busy = flow.phase === "replay";
  const firstGoose = goose && flow.manualReplay === 0;
  if (!film) return null;
  return (
    <>
      {busy && <SabotageCredit state={props.state} target={props.me?.id} />}
      <div hidden={!busy}>
        <RecordedGooseShot {...props} showing={firstGoose} />
        <SabotagedReplay
          firstGoose={firstGoose}
          busy={busy}
          film={film}
          costumeId={props.me?.costumeId}
          onResult={flow.completeReplay}
        >
          <LaunchPreview
            key={flow.manualReplay}
            costumeId={props.me?.costumeId}
            shot={film}
            origin={props.revealed?.adjusted.start ?? props.origin.point}
            roundLabel={roundLabel}
            onReplay={flow.replayAgain}
            onCameo={rememberCameo}
            onResult={flow.completeReplay}
          />
        </SabotagedReplay>
      </div>
    </>
  );
}
