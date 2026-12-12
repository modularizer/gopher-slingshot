/** The guide survives the connecting lobby being replaced by the live room. */
import { installAudio, unlockAudio } from "../audio/gameAudio";
import { BuildVersion } from "../BuildVersion";
import {
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { markGuideComplete, needsFirstRunGuide } from "./guideProgress";
import "./guide.css";

const GuideSteps = lazy(() => import("./GuideSteps"));
type GuideResource = "guide" | "faq" | "reopen";
const OpenGuide = createContext<((trigger: HTMLElement, resource?: GuideResource) => void) | null>(
  null,
);

/** Open the existing guide or FAQ without leaving the current room. */
export function useOpenGuide() {
  return useContext(OpenGuide);
}

const GuideIsOpen = createContext(false);

export function useGuideIsOpen(): boolean {
  return useContext(GuideIsOpen);
}

function firstRun(): boolean {
  try {
    return needsFirstRunGuide(window.localStorage);
  } catch {
    return true;
  }
}

function rememberGuide(): void {
  try {
    markGuideComplete(window.localStorage);
  } catch {
    // Access to window.localStorage itself may be denied.
  }
}

export function GuideEntry(): React.JSX.Element | null {
  const openGuide = useContext(OpenGuide);
  if (!openGuide) return null;
  return (
    <div className="guide-entry">
      <button
        className="guide-trigger"
        type="button"
        aria-haspopup="dialog"
        onClick={(event) => {
          openGuide(event.currentTarget, "reopen");
        }}
      >
        <span className="guide-trigger-icon" aria-hidden="true">
          ?
        </span>
        How to play
      </button>
    </div>
  );
}

export function GuideHost({
  autoOpen,
  children,
}: {
  autoOpen: boolean;
  children: ReactNode;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const id = useId();
  const [open, setOpen] = useState(() => autoOpen && firstRun());
  const [resource, setResource] = useState<GuideResource>();
  const bottomAction = resource === "guide" || resource === "reopen";

  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
  }, [open]);

  function close(): void {
    rememberGuide();
    dialog.current?.close();
  }

  function openFrom(button: HTMLElement, help?: GuideResource): void {
    setResource(help);
    trigger.current = button;
    unlockAudio();
    setOpen(true);
  }

  return (
    <OpenGuide.Provider value={openFrom}>
      <GuideIsOpen.Provider value={open && (!resource || resource === "reopen")}>
        {children}
      </GuideIsOpen.Provider>
      <dialog
        ref={dialog}
        className="guide-dialog"
        data-manual={resource ? "" : undefined}
        aria-labelledby={id}
        onClose={() => {
          rememberGuide();
          setOpen(false);
          trigger.current?.focus();
          trigger.current = null;
        }}
      >
        <header className="guide-banner">
          <h2 id={id}>How to play</h2>
          {!bottomAction && (
            <button type="button" className="secondary guide-skip" onClick={close}>
              I’ve got it
            </button>
          )}
        </header>
        <div className="guide-body">
          {open && (
            <Suspense fallback={<p role="status">Opening the guide…</p>}>
              <GuideSteps
                doneLabel="Continue to game"
                initialHelp={resource === "faq" ? resource : undefined}
                onDone={close}
              />
            </Suspense>
          )}
          {!bottomAction && <BuildVersion entry />}
        </div>
        {bottomAction && (
          <footer className="guide-dismiss">
            <button type="button" className="secondary guide-skip" onClick={close} autoFocus>
              I’ve got it
            </button>
            <BuildVersion entry />
          </footer>
        )}
      </dialog>
    </OpenGuide.Provider>
  );
}

export function GuidePage({ home }: { home: string }): React.JSX.Element {
  useEffect(installAudio, []);
  function visit(solo: boolean): void {
    rememberGuide();
    location.assign(solo ? home + "solo" : home);
  }
  return (
    <main className="guide-page">
      <div className="guide-banner">
        <h1>How to play</h1>
        <button
          type="button"
          className="secondary guide-skip"
          onClick={() => {
            visit(false);
          }}
        >
          I’ve got it
        </button>
      </div>
      <Suspense fallback={<p role="status">Opening the guide…</p>}>
        <GuideSteps
          doneLabel="Play solo"
          initialHelp={new URLSearchParams(location.search).get("help") ?? undefined}
          onDone={() => {
            visit(true);
          }}
        />
      </Suspense>
    </main>
  );
}
