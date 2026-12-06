/** One settings icon + modal, used by the room lobby. */
import { AudioSettings } from "./audio/AudioUi";
import { useContext, useId, useRef, useState, type ReactNode } from "react";
import { BuildVersion, rememberUpdateReturn, updateCheckUrl } from "./BuildVersion";
import { DiagnosticsContent } from "./diagnostics/DiagnosticsAccess";
import { GameShare } from "./GameShare";
import { SoloContext } from "./soloContext";
import { SettingsExtras } from "./settingsExtras";
import { FeedbackAccess } from "./feedback/FeedbackAccess";
import "./settingsModal.css";

export function SettingsModal({
  children,
  roomUrl,
}: {
  children: ReactNode;
  roomUrl: string;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  const [opened, setOpened] = useState(false);
  const [diagnostics, setDiagnostics] = useState(false);
  const placeExtras = useContext(SettingsExtras);
  const solo = useContext(SoloContext);
  return (
    <>
      <button
        type="button"
        className="secondary settings-button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-label="Settings"
        title="Settings"
        onClick={() => {
          setOpened(true);
          dialog.current?.showModal();
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      <dialog
        className="settings-dialog"
        ref={dialog}
        aria-labelledby={title}
        onClose={(event) => {
          if (event.target !== event.currentTarget) return;
          setDiagnostics(false);
          setOpened(false);
          trigger.current?.focus();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <header>
          <div>
            <h3 id={title}>{diagnostics ? "Diagnostics" : "Settings"}</h3>
            <BuildVersion />
            <a
              href={updateCheckUrl}
              className="link-button secondary settings-update"
              onClick={rememberUpdateReturn}
            >
              Check for updates
            </a>
          </div>
          <button
            type="button"
            className="secondary"
            aria-label="Close settings"
            autoFocus
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        {diagnostics ? (
          <>
            <button
              type="button"
              className="secondary settings-update"
              onClick={() => {
                setDiagnostics(false);
              }}
            >
              Back to settings
            </button>
            <DiagnosticsContent />
          </>
        ) : (
          <div className="settings-utilities">
            <button
              type="button"
              className="secondary settings-update"
              onClick={() => {
                setDiagnostics(true);
              }}
            >
              Diagnostics
            </button>
            <GameShare base={import.meta.env.BASE_URL} roomUrl={solo ? undefined : roomUrl} />
          </div>
        )}
        <FeedbackAccess active={opened && !diagnostics} />
        {!diagnostics && <div className="settings-extras" ref={placeExtras} />}
        {opened && !diagnostics && (
          <>
            <AudioSettings />
            {children}
          </>
        )}
      </dialog>
    </>
  );
}
