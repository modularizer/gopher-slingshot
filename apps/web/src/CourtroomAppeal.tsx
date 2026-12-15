/** The judge is theatrically slow; the score comes only from the replicated room verdict. */
import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import {
  courtWaitMs,
  eligibleAppeal,
  sharedCourtEnabled,
  type AppealCommand,
  type CourtCase,
  type CourtDecision,
  type CourtEvidence,
} from "./roomAppeals";
import { courtReactionHoldMs } from "./courtTurnChoice";
import { liveCase, localReactionEnd, watchedCase } from "./courtAudience";
import {
  CourtEvidencePicker,
  HearingActions,
  CourtRuling,
  type CourtChoices,
} from "./CourtEvidencePicker";
import { CourtAppealTrigger } from "./CourtAppealTrigger";
import { SceneAudioToggle } from "./audio/SceneAudioToggle";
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
  evidence: CourtEvidence;
  shared: boolean;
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

function useDismissAfter(close: () => void, dismissAt: number | undefined) {
  const dismiss = useRef(close);
  dismiss.current = close;
  useEffect(() => {
    if (dismissAt === undefined) return;
    const timer = window.setTimeout(
      () => {
        dismiss.current();
      },
      Math.max(0, dismissAt - Date.now()),
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [dismissAt]);
}

type HearingProps = {
  file: Filing;
  decision?: CourtDecision | undefined;
  close: () => void;
  again: () => void;
  canRefile: boolean;
  appellant?: { name: string; costume: string } | undefined;
  watching: boolean;
  canFileOwn: boolean;
  choices?: CourtChoices | undefined;
  dismissAt?: number | undefined;
};

function CourtHearing({
  file,
  decision,
  close,
  again,
  canRefile,
  appellant,
  watching,
  canFileOwn,
  choices,
  dismissAt,
}: HearingProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [artDone, setArtDone] = useState(false);
  const sawVerdict = useCallback(() => {
    setArtDone(true);
  }, []);
  const remaining = useCourtCountdown(file.filedAt);
  const decided = decision !== undefined && artDone;
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  useDismissAfter(close, dismissAt);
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
        <div className="appeal-hearing-tools">
          <SceneAudioToggle />
          <button type="button" aria-label="Close the courtroom" onClick={close}>
            ×
          </button>
        </div>
      </header>
      <Suspense fallback={<div className="appeal-courtroom" aria-hidden="true" />}>
        <CourtroomScene
          key={file.ticket}
          filedAt={file.filedAt}
          appellantCostume={appellant?.costume}
          evidence={file.evidence}
          onVerdict={sawVerdict}
        />
      </Suspense>
      <div className="appeal-docket">
        {appellant && <p className="appeal-appellant">{appellant.name} is appealing</p>}
        <div role="status" aria-live="polite">
          {decided ? <CourtRuling decision={decision} /> : <p>{docketStage(remaining)}</p>}
        </div>
        {!decided && <progress aria-label="Court deliberation" max="1" value={1 - remaining} />}
        <HearingActions
          {...{
            watching,
            canFileOwn,
            decided,
            canRefile,
            close,
            again,
            choices,
            shared: file.shared,
          }}
        />
      </div>
    </dialog>
  );
}

function filingOf(
  state: RoomState,
  pending: CourtCase | undefined,
  ticket: string,
  evidence: CourtEvidence = "cookie",
): Filing {
  const round = pending?.round ?? state.round;
  return {
    ticket,
    round,
    filedAt: pending?.filedAt ?? Date.now(),
    evidence: pending?.evidence ?? evidence,
    shared: pending?.shared ?? false,
  };
}

export function finalCourtroom(
  state: RoomState | null,
  match: string | undefined,
  who: string,
  send: SendCourt,
): React.JSX.Element | undefined {
  return state?.phase === "complete" && state.matchId === match ? (
    <CourtroomAppeal key={match} state={state} who={who} send={send} shortLabel />
  ) : undefined;
}

type CourtProps = {
  state: RoomState;
  who?: string | undefined;
  send?: SendCourt | undefined;
  soloReview?: ((ready: boolean) => void) | undefined;
  triggerTarget?: HTMLSpanElement | null;
  shortLabel?: boolean;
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
  const offer = state.courtOffer;
  const [file, setFile] = useState<Filing>();
  const [choosing, setChoosing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  function fileEvidence(evidence: CourtEvidence): void {
    const ticket = crypto.randomUUID().replaceAll("-", "");
    const next = filingOf(state, undefined, ticket, evidence);
    if (!send?.(next.round, { ticket, match, action: "file", evidence })) return;
    soloReview?.(false);
    setChoosing(false);
    setFile(next);
  }
  function select(action: "again" | "proceed" | "release"): void {
    if (offer) send?.(offer.round, { ticket: offer.ticket, match, action });
  }
  function submit(): void {
    if (pending) setFile(filingOf(state, pending, pending.ticket));
    else if (offer?.kind === "open") select("again");
    else if (!sharedCourtEnabled(state)) fileEvidence("cookie");
    else {
      soloReview?.(false);
      setChoosing(true);
    }
  }
  function cancelEvidence(): void {
    if (offer?.kind === "reserved") select("release");
    setChoosing(false);
    if (!file) soloReview?.(true);
    button.current?.focus();
  }
  function close(): void {
    if (pending && (!file || pending.ticket === file.ticket))
      send?.(pending.round, { ticket: pending.ticket, match, action: "withdraw" });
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
    choosing: offer ? offer.kind === "reserved" && offer.who === own : choosing,
    select,
    fileEvidence,
    cancelEvidence,
    canFile: eligible && (ready || Boolean(file)) && offer?.kind !== "reserved",
    canRefile: eligible && !pending,
    ruling: state.courtRulings?.find(({ ticket }) => ticket === file?.ticket),
  };
}
function ownFiling(props: CourtProps, court: ReturnType<typeof useCourtDialog>) {
  const pending = court.pending ?? court.ruling;
  if (court.file && pending?.ticket === court.file.ticket)
    return { ...court.file, shared: pending.shared ?? false };
  return (
    court.file ?? (court.pending && filingOf(props.state, court.pending, court.pending.ticket))
  );
}

function appellantDetails(state: RoomState, who: string | undefined) {
  const player = state.players.find(({ id }) => id === who);
  return player ? { name: player.name, costume: player.costumeId ?? "classic" } : undefined;
}
function audienceFiling(
  state: RoomState,
  { item, dismissAt, decision }: NonNullable<ReturnType<typeof watchedCase>>,
  dismiss: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>,
) {
  return {
    file: filingOf(state, item, item.ticket),
    appellant: appellantDetails(state, item.who),
    decision,
    dismissAt,
    close: () => {
      const key = state.courtOffer?.kind === "open" ? item.ticket + ":verdict" : item.ticket;
      dismiss((prior) => new Set([...prior, key]));
    },
  };
}

function useAudienceHearing(props: CourtProps) {
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());
  const lastSeen = useRef<string | undefined>(undefined);
  const watched = watchedCase(props.state, dismissed, props.who, lastSeen.current);
  lastSeen.current = watched?.item.ticket;
  const live = liveCase(props.state, props.who);
  const player = live && appellantDetails(props.state, live.who);
  return {
    hearing: watched && audienceFiling(props.state, watched, setDismissed),
    live:
      live && player
        ? {
            name: player.name,
            watch: () => {
              lastSeen.current = live.ticket;
              setDismissed(
                (prior) => new Set([...prior].filter((ticket) => ticket !== live.ticket)),
              );
            },
          }
        : undefined,
  };
}
function projectedChoiceTime(state: RoomState, ticket: string, fallback: number): number {
  const ruling = state.courtRulings?.find((ruling) => ruling.ticket === ticket);
  return ruling ? ruling.ruledAt + courtReactionHoldMs : fallback;
}

function choicesFor(
  props: CourtProps,
  court: ReturnType<typeof useCourtDialog>,
): CourtChoices | undefined {
  const offer = props.state.courtOffer;
  if (offer?.kind !== "open" || !props.send) return;
  if (!props.state.players.some(({ id, spectator }) => id === props.who && !spectator)) return;
  return {
    doneLabel: props.state.phase === "complete" ? "Done" : "Continue to game",
    canAppeal: court.eligible,
    readyAt: projectedChoiceTime(props.state, offer.ticket, offer.readyAt),
    done: () => {
      court.select("proceed");
    },
    again: court.submit,
  };
}

/** A single 3D hearing per screen, with separate simultaneous cases for each appellant. */
export function CourtroomAppeal(props: CourtProps) {
  const court = useCourtDialog(props);
  const audience = useAudienceHearing(props);
  const own = ownFiling(props, court);
  const offer = props.state.courtOffer;
  const choices = choicesFor(props, court);
  const hearing = own
    ? {
        file: own,
        appellant: appellantDetails(props.state, props.who),
        decision: court.ruling?.decision,
        dismissAt: localReactionEnd(props.state, court.ruling),
        close: court.close,
      }
    : audience.hearing;
  if (offer?.kind === "proceed") return null;
  return (
    <>
      <CourtAppealTrigger
        button={court.button}
        target={props.triggerTarget}
        file={court.submit}
        canFile={court.canFile}
        ownPending={Boolean(court.pending)}
        shortLabel={props.shortLabel}
        live={audience.live}
      />
      {court.choosing && (
        <CourtEvidencePicker pick={court.fileEvidence} cancel={court.cancelEvidence} />
      )}
      {hearing && !court.choosing && (
        <CourtHearing
          key={hearing.file.ticket}
          {...hearing}
          watching={!own}
          choices={choices}
          canFileOwn={court.eligible && court.ready}
          canRefile={court.canRefile}
          again={court.submit}
        />
      )}
    </>
  );
}
