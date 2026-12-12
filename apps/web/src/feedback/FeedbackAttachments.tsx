/** Local-only report attachments are optional and never captured until requested. */
import { useRef, useState } from "react";
import { previewFeedbackDiagnostics } from "./feedbackDiagnostics";
import { prepareFeedbackImage } from "./feedbackImage";
import type { FeedbackDiagnostics, FeedbackReceiver, FeedbackScreenshot } from "./feedbackReceiver";

const labels: Record<keyof FeedbackDiagnostics, string> = {
  build: "Game build",
  browser: "Browser family",
  platform: "Platform family",
  screen: "Display size",
  permissions: "Permission states",
  graphics: "Graphics status",
};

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

export function useAttachments() {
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

export function FeedbackAttachments({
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
