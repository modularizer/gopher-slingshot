/** Shared lazy diagnostics panel and an independent entry point for blocked room setup. */
import { lazy, Suspense, useId, useRef, useState } from "react";
import { FeedbackAccess } from "../feedback/FeedbackAccess";
import "../settingsModal.css";

const Panel = lazy(async () => ({
  default: (await import("./DiagnosticsPanel")).DiagnosticsPanel,
}));

export function DiagnosticsContent(): React.JSX.Element {
  return (
    <Suspense fallback={<p role="status">Opening diagnostics…</p>}>
      <Panel />
    </Suspense>
  );
}

export function DiagnosticsAccess(): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="secondary"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        Diagnostics
      </button>
      <dialog
        ref={dialog}
        className="settings-dialog"
        aria-labelledby={title}
        onClose={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <header>
          <h3 id={title}>Diagnostics</h3>
          <button
            type="button"
            className="secondary"
            aria-label="Close diagnostics"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        {open && <DiagnosticsContent />}
        <FeedbackAccess active={open} />
      </dialog>
    </>
  );
}
