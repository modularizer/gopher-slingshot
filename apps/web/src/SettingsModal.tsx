/** Lobby options: sound stays visible; less-used controls load only when requested. */
import { AudioSettings } from "./audio/AudioUi";
import { useEffect, useContext, useId, useRef, useState, type ReactNode } from "react";
import { BuildVersion } from "./BuildVersion";
import { DiagnosticsContent } from "./diagnostics/DiagnosticsAccess";
import { GameShareOptions } from "./GameShare";
import { OfflinePlaySettings, takeOfflineSettingsReopen } from "./OfflinePlaySettings";
import { SoloContext } from "./soloContext";
import { SettingsExtras } from "./settingsExtras";
import { FeedbackAccess } from "./feedback/FeedbackAccess";
import { SettingsHelp, SettingsWell } from "./SettingsWell";
import "./settingsModal.css";
import "./settingsPanels.css";

const icons = {
  game: "M7 4h10v3H7zm-3 6h16v3H4zm3 6h10v3H7z",
  aiming: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-5-3-2 4-4 2 2-4 4-2Z",
  permissions: "M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5Zm-4 10 3 3 5-6",
  photos: "M3 5h18v14H3zm0 12 5-5 4 4 3-3 6 5M16 9h.01",
  sharing:
    "m10 16-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m-2 10a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1m-5 6 6-6",
  guide: "M12 6C9 3 6 3 3 4v14c3-1 6-1 9 2 3-3 6-3 9-2V4c-3-1-6-1-9 2Zm0 0v14",
  feedback: "M4 5h16v11H9l-5 4V5Zm4 4h8m-8 3h5",
  support: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-10-3a2 2 0 1 1 3 2l-1 1v1m0 3h.01",
};

type Group = keyof typeof icons;

function SettingsSection({
  id,
  label,
  selected,
  toggle,
  children,
  persistent,
}: {
  id: Group;
  label: string;
  selected: Group | undefined;
  toggle: (value: Group) => void;
  children: ReactNode;
  persistent?: ReactNode;
}) {
  const open = selected === id;
  const contentId = useId();
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (id === "permissions" && open) {
      section.current?.scrollIntoView({ block: "start" });
    }
  }, [id, open]);
  return (
    <section
      className="settings-section"
      data-expanded={open}
      data-settings-section={id}
      ref={section}
    >
      <button
        className="settings-section-toggle"
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => {
          toggle(id);
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={icons[id]} />
        </svg>
        {label}
        <svg
          className="settings-chevron"
          width="15"
          height="15"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>
      <div id={contentId} className="settings-section-content" hidden={!open}>
        {open && children}
        {persistent}
      </div>
    </section>
  );
}

export function SettingsModal({
  game,
  aiming,
  permissions,
  photos,
  roomUrl,
  offlineSwitch,
}: {
  game?: ReactNode;
  aiming: ReactNode;
  permissions: ReactNode;
  photos: ReactNode;
  roomUrl: string;
  offlineSwitch: React.ComponentProps<typeof OfflinePlaySettings>;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  const diagnosticsButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const [opened, setOpened] = useState(false);
  const [diagnostics, setDiagnostics] = useState(false);
  const [selected, setSelected] = useState<Group>();
  const placeExtras = useContext(SettingsExtras);
  const solo = useContext(SoloContext);
  const showMenu = opened && !diagnostics;

  useEffect(() => {
    if (!takeOfflineSettingsReopen()) return;
    setOpened(true);
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (diagnostics) backButton.current?.focus();
  }, [diagnostics]);

  function toggle(group: Group): void {
    setSelected((previous) => (previous === group ? undefined : group));
  }

  return (
    <>
      <button
        type="button"
        className="secondary settings-button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={opened}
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
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.22.13a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.73v.25a2 2 0 0 1-1 1.74l-.15.08a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.22.13a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.22-.13a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.25a2 2 0 0 1 1-1.74l.15-.08a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.22-.13a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      <dialog
        className="settings-dialog"
        data-settings-menu
        ref={dialog}
        aria-labelledby={title}
        onClose={(event) => {
          if (event.target !== event.currentTarget) return;
          setDiagnostics(false);
          setOpened(false);
          setSelected(undefined);
          trigger.current?.focus();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <header>
          {diagnostics && (
            <button
              type="button"
              ref={backButton}
              className="secondary settings-back"
              aria-label="Back to settings"
              onClick={() => {
                setDiagnostics(false);
                window.requestAnimationFrame(() => diagnosticsButton.current?.focus());
              }}
            >
              ‹
            </button>
          )}
          <div className={diagnostics ? "settings-subtitle" : undefined}>
            <h3 id={title}>{diagnostics ? "Diagnostics" : "Settings"}</h3>
          </div>
          <button
            type="button"
            className="secondary"
            aria-label="Close settings"
            autoFocus
            onClick={() => {
              dialog.current?.close();
            }}
          >
            ×
          </button>
        </header>
        {opened && diagnostics && <DiagnosticsContent />}
        <div className="settings-menu" hidden={!showMenu}>
          {showMenu && (
            <>
              <AudioSettings />
              <OfflinePlaySettings {...offlineSwitch} />
            </>
          )}
          {game && (
            <SettingsSection id="game" label="Game rules" selected={selected} toggle={toggle}>
              {game}
            </SettingsSection>
          )}
          <SettingsSection
            id="aiming"
            label="Aiming & location"
            selected={selected}
            toggle={toggle}
          >
            {aiming}
          </SettingsSection>
          <SettingsSection id="permissions" label="Permissions" selected={selected} toggle={toggle}>
            {permissions}
          </SettingsSection>
          <SettingsSection id="photos" label="Location photos" selected={selected} toggle={toggle}>
            {photos}
          </SettingsSection>
          <SettingsSection
            id="sharing"
            label="Sharing & multiplayer"
            selected={selected}
            toggle={toggle}
            persistent={<div className="settings-extras" ref={placeExtras} />}
          >
            <GameShareOptions
              base={import.meta.env.BASE_URL}
              roomUrl={solo ? undefined : roomUrl}
            />
          </SettingsSection>
          <SettingsSection id="guide" label="How to play & FAQ" selected={selected} toggle={toggle}>
            <SettingsHelp />
          </SettingsSection>
          <SettingsSection id="support" label="Help & updates" selected={selected} toggle={toggle}>
            <SettingsWell title="Game version" icon="update">
              <BuildVersion settingsAction />
            </SettingsWell>
            <SettingsWell title="Something not working?" icon="support">
              <button
                ref={diagnosticsButton}
                type="button"
                className="secondary settings-action"
                onClick={() => {
                  setDiagnostics(true);
                }}
              >
                Diagnostics
              </button>
            </SettingsWell>
          </SettingsSection>
          <SettingsSection id="feedback" label="Feedback" selected={selected} toggle={toggle}>
            <FeedbackAccess active compact />
          </SettingsSection>
        </div>
      </dialog>
    </>
  );
}
