/** The judge is theatrically slow; the score comes only from the replicated room verdict. */
import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { courtWaitMs, eligibleAppeal, type AppealCommand, type CourtCase } from "./roomAppeals";
import type { RoomState } from "./room";
import "./courtroomAppeal.css";

const CourtroomScene = lazy(() =>
  import("./gopher/CourtroomScene").catch((error: unknown) => {
    console.debug("Courtroom animation unavailable", error);
    return { default: CourtroomFallback };
  }),
);

function CourtroomFallback({ onVerdict }: { onVerdict: () => void }) {
  useEffect(onVerdict, [onVerdict]);
  return (
    <div className="appeal-courtroom appeal-courtroom-offline" aria-hidden="true">
      ⚖
    </div>
  );
}

type SendCourt = (round: number, command: AppealCommand) => boolean;
interface Filing {
  ticket: string;
  round: number;
  filedAt: number;
  previous: number;
}

function pointsAt(state: RoomState, who: string, round: number): number {
  return state.scoreAppealAwards?.find((row) => row.who === who && row.round === round)?.bonus ?? 0;
}

function useCourtCountdown(filedAt: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const sync = () => {
      setNow(Date.now());
    };
    sync();
    const timer = window.setInterval(sync, 120);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return Math.max(0, Math.min(1, 1 - (now - filedAt) / courtWaitMs));
}

function docketStage(remaining: number) {
  if (remaining > 0.76) return "Filing paperwork…";
  if (remaining > 0.42) return "Examining the evidence…";
  return "The court is deliberating…";
}

function CourtHearing({
  file,
  granted,
  close,
  again,
  canRefile,
}: {
  file: Filing;
  granted: boolean;
  close: () => void;
  again: () => void;
  canRefile: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [artDone, setArtDone] = useState(false);
  const sawVerdict = useCallback(() => {
    setArtDone(true);
  }, []);
  const remaining = useCourtCountdown(file.filedAt);
  const decided = granted && artDone;
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="appeal-hearing"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <h3 id={heading}>Gopher Small Claims Court</h3>
        <button type="button" aria-label="Close the courtroom" onClick={close}>
          ×
        </button>
      </header>
      <Suspense fallback={<div className="appeal-courtroom" aria-hidden="true" />}>
        <CourtroomScene key={file.ticket} onVerdict={sawVerdict} />
      </Suspense>
      <div className="appeal-docket">
        <div role="status" aria-live="polite">
          {decided ? (
            <p className="appeal-verdict">
              <strong>Appeal granted. +1 point.</strong>
              <span>And one sympathy cookie.</span>
            </p>
          ) : (
            <p>{docketStage(remaining)}</p>
          )}
        </div>
        {!decided && <progress aria-label="Court deliberation" max="1" value={1 - remaining} />}
        {decided && (
          <div className="appeal-court-actions">
            <button type="button" className="secondary" onClick={close}>
              Done
            </button>
            {canRefile && (
              <button type="button" onClick={again}>
                Appeal again
              </button>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}

function filingOf(
  state: RoomState,
  who: string,
  pending: CourtCase | undefined,
  ticket: string,
): Filing {
  const round = pending?.round ?? state.round;
  return {
    ticket,
    round,
    filedAt: pending?.filedAt ?? Date.now(),
    previous: pointsAt(state, who, round),
  };
}

export function finalCourtroom(
  state: RoomState | null,
  match: string | undefined,
  who: string,
  send: SendCourt,
): React.JSX.Element | undefined {
  return state?.phase === "complete" && state.matchId === match ? (
    <CourtroomAppeal key={match} state={state} who={who} send={send} />
  ) : undefined;
}

type CourtProps = {
  state: RoomState;
  who?: string | undefined;
  send?: SendCourt | undefined;
  soloReview?: ((ready: boolean) => void) | undefined;
};

function courtStatus({ state, who, send, soloReview }: CourtProps) {
  const own = who ?? "";
  const match = state.matchId ?? "";
  const pending = state.scoreAppealCases?.find((item) => item.who === own);
  const ready = soloReview === undefined || state.replayGate?.ready.includes(own) === true;
  return {
    own,
    match,
    pending,
    ready,
    eligible: Boolean(send && own && match && eligibleAppeal(state, own, match)),
  };
}

function useCourtDialog(props: CourtProps) {
  const { state, send, soloReview } = props;
  const { own, match, pending, ready, eligible } = courtStatus(props);
  const [file, setFile] = useState<Filing>();
  const button = useRef<HTMLButtonElement>(null);
  function submit(): void {
    const ticket = pending?.ticket ?? crypto.randomUUID().replaceAll("-", "");
    const next = filingOf(state, own, pending, ticket);
    if (!pending && !send?.(next.round, { ticket, match, action: "file" })) return;
    soloReview?.(false);
    setFile(next);
  }
  function close(): void {
    if (file && pending?.ticket === file.ticket)
      send?.(file.round, { ticket: file.ticket, match, action: "withdraw" });
    soloReview?.(true);
    setFile(undefined);
    button.current?.focus();
  }
  return {
    file,
    button,
    submit,
    close,
    eligible,
    pending,
    ready,
    awarded: file ? pointsAt(state, own, file.round) > file.previous : false,
  };
}

/** Only a solo review may pause its own countdown. */
export function CourtroomAppeal(props: CourtProps) {
  const court = useCourtDialog(props);
  if (!court.eligible && !court.file) return null;
  return (
    <>
      <button
        className="secondary appeal-trigger"
        type="button"
        ref={court.button}
        onClick={court.submit}
        disabled={!court.ready && !court.file}
      >
        {court.pending ? "View appeal" : "Appeal my score"}
      </button>
      {court.file && (
        <CourtHearing
          key={court.file.ticket}
          file={court.file}
          granted={court.awarded}
          canRefile={court.eligible && !court.pending}
          close={court.close}
          again={court.submit}
        />
      )}
    </>
  );
}
