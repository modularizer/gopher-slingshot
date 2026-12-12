/** Show playful, spoiler-free exhibits before each courtroom hearing is filed. */
import { useEffect, useId, useRef, useState } from "react";
import type { CourtDecision, CourtEvidence } from "./roomAppeals";

export function CourtEvidencePicker({
  pick,
  cancel,
}: {
  pick: (evidence: CourtEvidence) => void;
  cancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="appeal-hearing appeal-evidence"
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
    >
      <header>
        <h3 id={title}>What’s your evidence?</h3>
        <button type="button" aria-label="Cancel appeal" onClick={cancel}>
          ×
        </button>
      </header>
      <div className="appeal-evidence-options">
        <button
          type="button"
          onClick={() => {
            pick("glitch");
          }}
        >
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M5 7h22v16H5zM11 27h10M9 16h4l2-4 3 8 2-4h3" />
          </svg>
          The game glitched
        </button>
        <button
          type="button"
          onClick={() => {
            pick("cookie");
          }}
        >
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path
              className="cookie-crust"
              d="M28 17A12 12 0 1 1 15 4a6 6 0 0 0 7 7 5 5 0 0 0 6 6Z"
            />
            <path d="M11 12h.1m1.9 8h.1m8-3h.1m-2.1 7h.1" />
          </svg>
          Give the judge a cookie
        </button>
      </div>
    </dialog>
  );
}

/** Small courtroom mark for the appeal trigger. */
export function GavelIcon() {
  return (
    <svg className="appeal-gavel" viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
      <path
        d="m13 3 6 6-4 4-6-6Zm-2 7-7 7c-.8.8-.8 1.7 0 2.5s1.7.8 2.5 0l7-7M13 20h8M15 17h4l2 3h-8Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface CourtChoices {
  doneLabel: string;
  canAppeal: boolean;
  readyAt: number;
  done: () => void;
  again: () => void;
}

/** An open verdict gives every active player the same two controls. */
export function SharedCourtActions({ choices }: { choices: CourtChoices }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const delay = Math.max(0, choices.readyAt - Date.now());
    const timer = window.setTimeout(() => {
      setNow(Date.now());
    }, delay + 12);
    return () => {
      window.clearTimeout(timer);
    };
  }, [choices.readyAt]);
  if (choices.readyAt > now) return null;
  return (
    <div className="appeal-court-actions">
      <button type="button" className="secondary" onClick={choices.done}>
        {choices.doneLabel}
      </button>
      {choices.canAppeal && (
        <button type="button" onClick={choices.again}>
          Appeal again
        </button>
      )}
    </div>
  );
}

/** Use a shared verdict choice when available; otherwise show local hearing controls. */
export function HearingActions({
  watching,
  canFileOwn,
  decided,
  shared,
  choices,
  canRefile,
  close,
  again,
}: {
  watching: boolean;
  canFileOwn: boolean;
  decided: boolean;
  shared: boolean;
  choices?: CourtChoices | undefined;
  canRefile: boolean;
  close: () => void;
  again: () => void;
}) {
  if (decided && shared) return choices ? <SharedCourtActions choices={choices} /> : null;
  if (watching)
    return (
      canFileOwn && (
        <div className="appeal-court-actions">
          <button type="button" onClick={again}>
            Appeal my score
          </button>
        </div>
      )
    );
  return (
    decided && (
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
    )
  );
}

/** Final judgment copy for the two evidence paths. */
export function CourtRuling({ decision }: { decision?: CourtDecision | undefined }) {
  return decision === "denied" ? (
    <p className="appeal-verdict appeal-denied">
      <strong>Appeal denied. No points awarded.</strong>
      <span>“That’s not a glitch. That’s your shot.”</span>
    </p>
  ) : (
    <p className="appeal-verdict">
      <strong>Appeal granted. +1 point.</strong>
      <span>“The cookie is admissible.”</span>
    </p>
  );
}
