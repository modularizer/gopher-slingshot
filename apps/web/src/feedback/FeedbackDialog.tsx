/** A draft stays local until the player submits; an uncertain submit can be retried exactly. */
import { useId, useRef, useState } from "react";
import { FeedbackRatings } from "./FeedbackRatings";
import { ratingReportText, type RatingAnswers } from "./ratingReport";
import { FeedbackAttachments, useAttachments } from "./FeedbackAttachments";
import {
  descriptionLength,
  saveFeedback,
  summaryLength,
  type FeedbackCategory,
  type FeedbackReceiver,
  type FeedbackReport,
} from "./feedbackReceiver";

type Draft = { category: FeedbackCategory; summary: string; description: string };
type Survey = { ratings: RatingAnswers; comments: string };
type FeedbackMode = "ratings" | "report";
const empty: Draft = { category: "bug", summary: "", description: "" };
const emptySurvey: Survey = { ratings: {}, comments: "" };

function reportDraft(mode: FeedbackMode, issue: Draft, survey: Survey): Draft | undefined {
  if (mode === "report") {
    const summary = issue.summary.trim();
    return summary ? { ...issue, summary, description: issue.description.trim() } : undefined;
  }
  const description = ratingReportText(survey.ratings, survey.comments);
  return description ? { category: "other", summary: "Game feedback", description } : undefined;
}
type Attempt = { receiver: FeedbackReceiver; report: FeedbackReport };

function validCategory(value: string): value is FeedbackCategory {
  return value === "bug" || value === "idea" || value === "other";
}

function IssueFields({
  draft,
  setDraft,
  items,
  receiver,
}: {
  draft: Draft;
  setDraft: (draft: Draft) => void;
  items: ReturnType<typeof useAttachments>;
  receiver: FeedbackReceiver | undefined;
}): React.JSX.Element {
  const categoryId = useId();
  return (
    <>
      <label>
        <span id={categoryId}>Category</span>
        <select
          aria-labelledby={categoryId}
          value={draft.category}
          onChange={(event) => {
            const category = event.currentTarget.value;
            if (validCategory(category)) setDraft({ ...draft, category });
          }}
        >
          <option value="bug">Bug</option>
          <option value="idea">Feature idea</option>
          <option value="other">General feedback</option>
        </select>
      </label>
      <label>
        Summary
        <input
          type="text"
          required
          maxLength={summaryLength}
          value={draft.summary}
          onChange={(event) => {
            setDraft({ ...draft, summary: event.currentTarget.value });
          }}
        />
      </label>
      <label>
        Details (optional)
        <textarea
          rows={3}
          maxLength={descriptionLength}
          value={draft.description}
          onChange={(event) => {
            setDraft({ ...draft, description: event.currentTarget.value });
          }}
        />
      </label>
      <FeedbackAttachments receiver={receiver} items={items} />
    </>
  );
}

function FeedbackModeButtons({
  mode,
  onMode,
}: {
  mode: FeedbackMode;
  onMode: (mode: FeedbackMode) => void;
}): React.JSX.Element {
  return (
    <div className="feedback-mode" role="group" aria-label="Feedback type">
      <button
        type="button"
        aria-pressed={mode === "ratings"}
        onClick={() => {
          onMode("ratings");
        }}
      >
        Rate the game
      </button>
      <button
        type="button"
        aria-pressed={mode === "report"}
        onClick={() => {
          onMode("report");
        }}
      >
        Report an issue
      </button>
    </div>
  );
}

function FeedbackForm({
  draft,
  setDraft,
  mode,
  setMode,
  survey,
  setSurvey,
  canSubmit,
  begin,
  edit,
  items,
  receiver,
  sending,
  failed,
}: {
  mode: FeedbackMode;
  setMode: (mode: FeedbackMode) => void;
  survey: Survey;
  setSurvey: (ratings: RatingAnswers, comments: string) => void;
  canSubmit: boolean;
  draft: Draft;
  setDraft: (draft: Draft) => void;
  begin: () => void;
  edit: () => void;
  items: ReturnType<typeof useAttachments>;
  receiver: FeedbackReceiver | undefined;
  sending: boolean;
  failed: boolean;
}): React.JSX.Element {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        begin();
      }}
    >
      <p>Goes privately to the game maintainer. Please leave out contact details.</p>
      <fieldset disabled={sending || failed}>
        <FeedbackModeButtons mode={mode} onMode={setMode} />
        {mode === "ratings" ? (
          <FeedbackRatings ratings={survey.ratings} comments={survey.comments} change={setSurvey} />
        ) : (
          <IssueFields draft={draft} setDraft={setDraft} items={items} receiver={receiver} />
        )}
      </fieldset>
      {failed && !sending && (
        <p role="alert">
          No save receipt came back. Your draft is still here. Retry sends the same report.
        </p>
      )}
      {sending && <p role="status">Waiting for a save receipt…</p>}
      <div className="feedback-actions">
        {failed && (
          <button
            className="secondary"
            type="button"
            disabled={sending}
            title="Editing creates a new report; retry first to avoid a duplicate."
            onClick={edit}
          >
            Edit as new report
          </button>
        )}
        <button type="submit" disabled={sending || !canSubmit}>
          {failed ? "Retry same report" : "Send private feedback"}
        </button>
      </div>
    </form>
  );
}

export function FeedbackDialog({
  receiver,
  initialMode = "ratings",
}: {
  receiver: FeedbackReceiver | undefined;
  initialMode?: FeedbackMode;
}): React.JSX.Element {
  const [draft, setDraft] = useState<Draft>(empty);
  const [mode, setMode] = useState<FeedbackMode>(initialMode);
  const [survey, setSurvey] = useState<Survey>(emptySurvey);
  const [visible, setVisible] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<Attempt>();
  const [savedId, setSavedId] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const heading = useId();
  const items = useAttachments();
  const preparedDraft = reportDraft(mode, draft, survey);
  const attachmentsBusy = mode === "report" && (items.encoding || items.reading);
  const canSubmit = Boolean(failed || (receiver && preparedDraft && !attachmentsBusy));

  async function submit(attempt: Attempt): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    const saved = await saveFeedback(attempt.receiver, attempt.report);
    inFlight.current = false;
    setSending(false);
    if (!saved) {
      setFailed(attempt);
      return;
    }
    setSavedId(attempt.report.id);
    setFailed(undefined);
    setDraft(empty);
    setSurvey(emptySurvey);
    items.dropImage();
    items.changeDiagnostics(false);
  }

  function begin(): void {
    if (failed) {
      void submit(failed);
      return;
    }
    if (!receiver || !preparedDraft || attachmentsBusy) return;
    void submit({
      receiver,
      report: {
        ...preparedDraft,
        id: crypto.randomUUID(),
        ...(mode === "report" && items.screenshot && { screenshot: items.screenshot }),
        ...(mode === "report" && items.diagnostics && { diagnostics: items.diagnostics }),
      },
    });
  }

  function close(): void {
    if (!sending) dialog.current?.close();
  }

  return (
    <>
      {receiver && (
        <button
          type="button"
          className="secondary"
          aria-haspopup="dialog"
          ref={trigger}
          onClick={() => {
            setSavedId("");
            setVisible(true);
            dialog.current?.showModal();
          }}
        >
          Give feedback
        </button>
      )}
      <dialog
        ref={dialog}
        className="feedback-dialog"
        aria-labelledby={heading}
        onCancel={(event) => {
          if (sending) event.preventDefault();
        }}
        onClose={(event) => {
          if (event.currentTarget.open) return;
          setVisible(false);
          setSavedId("");
          trigger.current?.focus();
        }}
      >
        <header>
          <h3 id={heading}>Private feedback</h3>
          <button
            type="button"
            className="secondary feedback-close"
            onClick={close}
            disabled={sending}
            aria-label="Close feedback"
          >
            ×
          </button>
        </header>
        {visible &&
          (savedId ? (
            <div className="feedback-receipt">
              <p role="status">
                <strong>Saved.</strong> Thanks for the feedback.
              </p>
              <p>
                Receipt: <code>{savedId}</code>
              </p>
              <button type="button" onClick={close}>
                Done
              </button>
            </div>
          ) : (
            <FeedbackForm
              mode={mode}
              setMode={setMode}
              survey={survey}
              setSurvey={(ratings, comments) => {
                setSurvey({ ratings, comments });
              }}
              canSubmit={canSubmit}
              draft={draft}
              setDraft={setDraft}
              begin={begin}
              edit={() => {
                setFailed(undefined);
              }}
              items={items}
              receiver={receiver}
              sending={sending}
              failed={Boolean(failed)}
            />
          ))}
      </dialog>
    </>
  );
}
