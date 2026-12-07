/** Compact controls for a join QR and the display's private phone controller QR. */
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePhoneControllerPairing, type PairStatus } from "./PhoneControllerSession";
import qrcode from "./vendor/qrcode-generator.min.mjs";
import { roomInviteDestination } from "./roomInviteDestination";
import { useRoomNavigation } from "./roomNavigation";
import "./roomQRCodes.css";

const RoomQrScanner = lazy(() => import("./RoomQrScanner"));

type Panel = "invite" | "controller";
const label: Record<Panel, string> = {
  invite: "Room sharing QR code",
  controller: "Phone controller QR code",
};
const pairingLabel: Record<PairStatus, string> = {
  waiting: "Scan with your phone to aim and fire from it.",
  paired: "Phone paired. Its controls now work on this display.",
  disconnected: "Phone disconnected. Reopen it or reset pairing.",
  unavailable: "Controller pairing is unavailable. Use HTTPS or localhost.",
};

function QRImage({ url, title }: { url: string; title: string }): React.JSX.Element {
  const src = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    return qr.createDataURL(6, 24);
  }, [url]);
  return <img src={src} width={172} height={172} alt={title} />;
}

function QRIcon({ kind }: { kind: Panel }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === "invite" ? (
        <path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h3v3h3v3m-6-3v3h3M12 12h1m8 0v3M3 12h4m5 9v-4" />
      ) : (
        <path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm1 10 8-5m-5 10h2" />
      )}
    </svg>
  );
}

function CameraIcon(): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 8h4l2-3h6l2 3h4v12H3z" />
      <circle cx="12" cy="14" r="3" />
    </svg>
  );
}

function controllerURL(roomURL: string, token: string): string {
  const url = new URL(roomURL);
  url.hash = new URLSearchParams({ controller: token }).toString();
  return url.href;
}

function InvitePanel({
  url,
  scanning,
  toggle,
  onCode,
}: {
  url: string;
  scanning: boolean;
  toggle: () => void;
  onCode: (value: string) => boolean;
}): React.JSX.Element {
  return (
    <>
      {scanning ? (
        <Suspense fallback={<p role="status">Opening scanner…</p>}>
          <RoomQrScanner onCode={onCode} />
        </Suspense>
      ) : (
        <>
          <QRImage url={url} title={label.invite} />
          <p>Scan to join the room.</p>
        </>
      )}
      <button type="button" className="secondary room-qr-action" onClick={toggle}>
        {!scanning && <CameraIcon />}
        {scanning ? "Back to my QR code" : "Scan a room QR code"}
      </button>
    </>
  );
}

function PairPanel({
  url,
  pair,
}: {
  url: string;
  pair: ReturnType<typeof usePhoneControllerPairing>;
}): React.JSX.Element | null {
  if (!pair) return null;
  return (
    <>
      {pair.token && <QRImage url={controllerURL(url, pair.token)} title={label.controller} />}
      <p role="status">{pairingLabel[pair.status]}</p>
      <button className="secondary" type="button" onClick={pair.reset}>
        Reset pairing
      </button>
    </>
  );
}

const dialogHeading = {
  invite: "Share this room",
  scan: "Scan a room QR code",
  controller: "Pair a phone controller",
};

export function RoomQRCodes({
  roomURL,
  controllerSlot,
  phoneMode,
}: {
  roomURL: string;
  phoneMode: boolean;
  /** Where the phone-controller button goes; the bar keeps only the invite code. */
  controllerSlot?: HTMLElement | null;
}): React.JSX.Element {
  const pair = usePhoneControllerPairing();
  const navigate = useRoomNavigation();
  const [open, setOpen] = useState<Panel | "scan" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const title = useId();
  const modes: Panel[] = pair && phoneMode ? ["invite", "controller"] : ["invite"];
  const controller = open === "controller";
  const scanning = open === "scan";
  function closePanel(): void {
    dialog.current?.close();
    setOpen(null);
    opener.current?.focus();
  }
  function joinScannedRoom(value: string): boolean {
    const destination = roomInviteDestination(value, import.meta.env.BASE_URL, location.origin);
    if (!destination) return false;
    closePanel();
    navigate(destination);
    return true;
  }
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
  }, [open]);
  return (
    <>
      {modes.map((kind) => {
        const inSettings = kind === "controller" && controllerSlot;
        const button = (
          <button
            key={kind}
            className="secondary room-qr-toggle"
            type="button"
            aria-label={label[kind]}
            title={label[kind]}
            aria-haspopup="dialog"
            onClick={(event) => {
              opener.current = event.currentTarget;
              if (kind === "controller") pair?.start();
              setOpen(kind);
            }}
          >
            <QRIcon kind={kind} />
            {inSettings && <span>Pair a phone controller</span>}
          </button>
        );
        return inSettings ? createPortal(button, controllerSlot, kind) : button;
      })}
      {open && (
        <dialog
          className="room-qr-dialog"
          ref={dialog}
          aria-labelledby={title}
          onCancel={(event) => {
            event.preventDefault();
            closePanel();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closePanel();
          }}
        >
          <header>
            <h3 id={title}>{dialogHeading[open]}</h3>
            <button
              type="button"
              className="secondary"
              aria-label={scanning ? "Close scanner" : "Close QR code"}
              autoFocus
              onClick={closePanel}
            >
              ×
            </button>
          </header>
          {controller ? (
            <PairPanel url={roomURL} pair={pair} />
          ) : (
            <InvitePanel
              url={roomURL}
              scanning={scanning}
              toggle={() => {
                setOpen(scanning ? "invite" : "scan");
              }}
              onCode={joinScannedRoom}
            />
          )}
        </dialog>
      )}
    </>
  );
}
