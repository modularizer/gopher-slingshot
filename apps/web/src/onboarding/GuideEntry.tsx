/** Keep the optional tutorial in the lobby and load its diagrams only when someone opens it. */
import { lazy, Suspense, useId, useRef, useState } from "react";
import "./guide.css";

const GuideSteps = lazy(() => import("./GuideSteps"));
const dismissalKey = "gopher-guide-offered-v1";

function introDismissed(): boolean {
  try {
    return localStorage.getItem(dismissalKey) === "yes";
  } catch {
    return false;
  }
}

function rememberGuide(): void {
  try {
    localStorage.setItem(dismissalKey, "yes");
  } catch {
    // Private storage is optional; the guide still works without it.
  }
}

export function GuideEntry(): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [intro, setIntro] = useState(() => !introDismissed());
  const [open, setOpen] = useState(false);

  function dismiss(): void {
    setIntro(false);
    rememberGuide();
  }

  return (
    <div className="guide-entry" data-new={intro || undefined}>
      <button
        className="guide-trigger"
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <span className="guide-trigger-icon" aria-hidden="true">
          ?
        </span>
        <span>
          How to play
          {intro && <small>A quick first-shot tour</small>}
        </span>
      </button>
      {intro && (
        <button
          className="guide-dismiss"
          type="button"
          aria-label="Dismiss tutorial hint"
          onClick={dismiss}
        >
          ×
        </button>
      )}
      <dialog
        ref={dialog}
        className="guide-dialog"
        aria-labelledby={id}
        onClose={() => {
          dismiss();
          setOpen(false);
          trigger.current?.focus();
        }}
      >
        <header className="guide-banner">
          <h2 id={id}>How to play</h2>
          <button
            type="button"
            className="guide-close"
            aria-label="Close how to play"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        {open && (
          <Suspense fallback={<p role="status">Opening the guide…</p>}>
            <GuideSteps doneLabel="Back to lobby" onDone={() => dialog.current?.close()} />
          </Suspense>
        )}
      </dialog>
    </div>
  );
}

export function GuidePage({ home }: { home: string }): React.JSX.Element {
  return (
    <main className="guide-page">
      <div className="guide-banner">
        <h1>How to play</h1>
        <a href={home}>Back to game</a>
      </div>
      <Suspense fallback={<p role="status">Opening the guide…</p>}>
        <GuideSteps
          doneLabel="Play solo"
          onDone={() => {
            rememberGuide();
            location.assign(home + "solo");
          }}
        />
      </Suspense>
    </main>
  );
}
