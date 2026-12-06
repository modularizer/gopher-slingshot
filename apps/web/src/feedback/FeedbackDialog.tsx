/** A draft stays local until the player submits; an uncertain submit can be retried exactly. */
import { useId, useRef, useState } from "react";
import { previewFeedbackDiagnostics } from "./feedbackDiagnostics";
import { prepareFeedbackImage } from "./feedbackImage";
import {
  descriptionLength,
  saveFeedback,
  summaryLength,
  type FeedbackCategory,
  type FeedbackDiagnostics,
  type FeedbackReceiver,
  type FeedbackReport,
  type FeedbackScreenshot,
} from "./feedbackReceiver";

const labels: Record<keyof FeedbackDiagnostics, string> = {
  build: "Game build",
  browser: "Browser family",
  platform: "Platform family",
  screen: "Display size",
  permissions: "Permission states",
  graphics: "Graphics status",
};

type Draft = { category: FeedbackCategory; summary: string; description: string };
const empty: Draft = { category: "bug", summary: "", description: "" };
type Attempt = { receiver: FeedbackReceiver; report: FeedbackReport };

function validCategory(value: string): value is FeedbackCategory {
  return value === "bug" || value === "idea" || value === "other";
}

function DiagnosticsPreview({ fields }: { fields: FeedbackDiagnostics }): React.JSX.Element {
  return (
    <dl className="feedback-preview">
      {(Object.keys(labels) as (keyof FeedbackDiagnostics)[]).map((key) =>
        fields[key] ? (
          <div key={key}>
            <dt>{labels[key]}</dt>
            <dd>{fields[key]}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

function useAttachments() {
  const [screenshot, setScreenshot] = useState<FeedbackScreenshot>();
  const [encoding, setEncoding] = useState(false);
  const [imageError, setImageError] = useState("");
  const [diagnostics, setDiagnostics] = useState<FeedbackDiagnostics>();
  const [reading, setReading] = useState(false);
  const imageTicket = useRef(0);
  const diagnosticsTicket = useRef(0);

  async function choose(file: File, max: number): Promise<void> {
    const turn = ++imageTicket.current;
    setEncoding(true);
    setImageError("");
    try {
      const next = await prepareFeedbackImage(file, max);
      if (imageTicket.current === turn) setScreenshot(next);
    } catch (e: unknown) {
      if (imageTicket.current === turn)
        setImageError(e instanceof Error ? e.message : "Couldn’t prepare that screenshot.");
    } finally {
      if (imageTicket.current === turn) setEncoding(false);
    }
  }

  function dropImage(): void {
    imageTicket.current++;
    setScreenshot(undefined);
    setEncoding(false);
    setImageError("");
  }

  function changeDiagnostics(attach: boolean): void {
    const turn = ++diagnosticsTicket.current;
    setReading(attach);
    if (!attach) {
      setDiagnostics(undefined);
      return;
    }
    void previewFeedbackDiagnostics()
      .then((result) => {
        if (diagnosticsTicket.current === turn) setDiagnostics(result);
      })
      .catch(() => undefined)
      .finally(() => {
        if (diagnosticsTicket.current === turn) setReading(false);
      });
  }
  return {
    screenshot,
    encoding,
    imageError,
    diagnostics,
    reading,
    choose,
    dropImage,
    changeDiagnostics,
  };
}

function FeedbackAttachments({
  receiver,
  items,
}: {
  receiver: FeedbackReceiver | undefined;
  items: ReturnType<typeof useAttachments>;
}): React.JSX.Element {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="feedback-attachments">
      <label>
        Screenshot (optional)
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const chosen = event.currentTarget.files?.[0];
            if (chosen && receiver) void items.choose(chosen, receiver.maxImageBytes);
          }}
        />
      </label>
      {items.encoding && <p role="status">Preparing screenshot…</p>}
      {items.imageError && <p role="alert">{items.imageError}</p>}
      {items.screenshot && (
        <div className="feedback-photo">
          <img
            src={`data:${items.screenshot.mime};base64,${items.screenshot.data}`}
            alt="Screenshot attached to this report"
          />
          <button
            className="secondary"
            type="button"
            onClick={() => {
              items.dropImage();
              if (file.current) file.current.value = "";
            }}
          >
            Remove screenshot
          </button>
        </div>
      )}
      <label className="feedback-check">
        <input
          type="checkbox"
          checked={Boolean(items.diagnostics || items.reading)}
          onChange={(event) => {
            items.changeDiagnostics(event.currentTarget.checked);
          }}
        />
        Include basic diagnostics
      </label>
      {items.reading && <p role="status">Preparing diagnostics…</p>}
      {items.diagnostics && <DiagnosticsPreview fields={items.diagnostics} />}
    </div>
  );
}

function FeedbackForm({
  draft,
  setDraft,
  begin,
  edit,
  items,
  receiver,
  sending,
  failed,
}: {
  draft: Draft;
  setDraft: (draft: Draft) => void;
  begin: () => void;
  edit: () => void;
  items: ReturnType<typeof useAttachments>;
  receiver: FeedbackReceiver | undefined;
  sending: boolean;
  failed: boolean;
}): React.JSX.Element {
  const categoryId = useId();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        begin();
      }}
    >
      <p>
        Your report goes to the game maintainer, not the public issue tracker. Don’t include contact
        details or anything private in your screenshot.
      </p>
      <fieldset disabled={sending || failed}>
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
        <button
          type="submit"
          disabled={sending || items.encoding || items.reading || !draft.summary.trim()}
        >
          {failed ? "Retry same report" : "Send private feedback"}
        </button>
      </div>
    </form>
  );
}

export function FeedbackDialog({
  receiver,
}: {
  receiver: FeedbackReceiver | undefined;
}): React.JSX.Element {
  const [draft, setDraft] = useState<Draft>(empty);
  const [visible, setVisible] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<Attempt>();
  const [savedId, setSavedId] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const heading = useId();
  const items = useAttachments();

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
    items.dropImage();
    items.changeDiagnostics(false);
  }

  function begin(): void {
    if (failed) {
      void submit(failed);
      return;
    }
    const summary = draft.summary.trim();
    if (!receiver || !summary || items.encoding || items.reading) return;
    void submit({
      receiver,
      report: {
        ...draft,
        summary,
        description: draft.description.trim(),
        id: crypto.randomUUID(),
        ...(items.screenshot && { screenshot: items.screenshot }),
        ...(items.diagnostics && { diagnostics: items.diagnostics }),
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
          Feedback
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
