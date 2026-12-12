/** Manage browser grants without joining a call, turning on a camera feed, or changing the course. */
import { useEffect, useId, useRef, useState } from "react";
import { motionAccess } from "./controls";
import {
  cameraPermissionIssue,
  type Capability,
  type PermissionIssue,
} from "./devicePermissionRecovery";
import { LaunchPrivacyChoices } from "./LaunchPrivacySettings";
import { PermissionRecovery } from "./PermissionRecovery";
import { usePermissionStatus, type Status } from "./permissionStatus";
import { SettingsWell } from "./SettingsWell";
import type { useLobbyDevices } from "./useLobbyDevices";
import "./devicePermissionSettings.css";

export type DevicePermissions = ReturnType<typeof useLobbyDevices>["permissions"];

type Attempt = "idle" | "asking" | "allowed" | PermissionIssue;
type Request = () => Promise<"allowed" | PermissionIssue>;

const permissionNames = {
  location: "geolocation",
  motion: "gyroscope",
  camera: "camera",
  microphone: "microphone",
} as const;

async function checkLocation(): Promise<"allowed" | PermissionIssue> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      resolve("no-response");
    }, 15_000);
    const finish = (outcome: "allowed" | PermissionIssue): void => {
      window.clearTimeout(timer);
      resolve(outcome);
    };
    navigator.geolocation.getCurrentPosition(
      () => {
        finish("allowed");
      },
      (error) => {
        finish(error.code === 1 ? "denied" : "no-reading");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 0 },
    );
  });
}

async function checkMedia(
  capability: "camera" | "microphone",
): Promise<"allowed" | PermissionIssue> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: capability === "camera",
      audio: capability === "microphone",
    });
    for (const track of stream.getTracks()) track.stop();
    return "allowed";
  } catch (error) {
    return cameraPermissionIssue(error);
  }
}

function PermissionRow({
  capability,
  title,
  description,
  icon,
  supported,
  live,
  privacy,
  request,
}: {
  capability: Capability;
  title: string;
  description: string;
  icon: React.ComponentProps<typeof SettingsWell>["icon"];
  supported: boolean;
  live?: boolean;
  privacy?: React.ReactNode;
  request: Request;
}) {
  const permission = usePermissionStatus(permissionNames[capability], supported);
  const [attempt, setAttempt] = useState<Attempt>("idle");
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (permission === "prompt") {
      setAttempt((current) => (current === "asking" ? current : "idle"));
    }
  }, [permission]);
  const { granted, issue } = permissionOutcome(supported, permission, attempt, live);
  const state = permissionLabel(supported, granted, attempt, issue);
  async function allow(): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    setAttempt("asking");
    let result: Attempt;
    try {
      result = await request();
    } catch {
      result = "unsupported";
    } finally {
      busy.current = false;
    }
    if (mounted.current) setAttempt(result);
  }
  return (
    <SettingsWell icon={icon} title={title}>
      <p>{description}</p>
      {privacy}
      <div className="device-permission-status">
        <span data-granted={granted} role="status" aria-label={`${title}: ${state}`}>
          {state}
        </span>
        {supported && (!granted || issue) && (
          <button
            type="button"
            className="secondary"
            disabled={attempt === "asking"}
            onClick={() => void allow()}
          >
            {issue ? `Retry ${title.toLowerCase()}` : `Allow ${title.toLowerCase()}`}
          </button>
        )}
      </div>
      {issue && <PermissionRecovery capability={capability} issue={issue} />}
    </SettingsWell>
  );
}

function permissionOutcome(
  supported: boolean,
  permission: Status,
  attempt: Attempt,
  live?: boolean,
) {
  const granted =
    supported &&
    permission !== "denied" &&
    (Boolean(live) || permission === "granted" || attempt === "allowed");
  const issue = currentIssue(supported, permission, attempt);
  return { granted, issue };
}

function currentIssue(
  supported: boolean,
  permission: Status,
  attempt: Attempt,
): PermissionIssue | undefined {
  if (attempt === "asking" || !supported) return;
  if (permission === "denied") return "denied";
  if (attempt !== "idle" && attempt !== "allowed") return attempt;
  return undefined;
}

function permissionLabel(
  supported: boolean,
  granted: boolean,
  attempt: Attempt,
  issue: PermissionIssue | undefined,
): string {
  if (!supported) return "Unavailable here";
  if (attempt === "asking") return "Checking…";
  if (issue === "denied") return "Blocked";
  if (granted) return "Allowed";
  if (issue) return "Needs attention";
  return "Not confirmed";
}

export function DevicePermissionSettings({
  devices,
}: {
  devices: DevicePermissions;
}): React.JSX.Element {
  const media =
    window.isSecureContext &&
    typeof (Reflect.get(navigator, "mediaDevices") as MediaDevices | undefined)?.getUserMedia ===
      "function";
  return (
    <div className="device-permission-list">
      <PermissionRow
        capability="location"
        title="Location"
        description="We use your location to judge shots from where you are. City spots don’t need it."
        icon="pin"
        supported={window.isSecureContext && Boolean(navigator.geolocation)}
        live={devices.locationReady}
        privacy={
          window.isSecureContext && Boolean(navigator.geolocation) && <LaunchPrivacyChoices />
        }
        request={devices.location ?? checkLocation}
      />
      <PermissionRow
        capability="motion"
        title="Motion"
        description="Aim by moving your phone."
        icon="aim"
        supported={motionAccess() === "ready"}
        live={devices.motionReady}
        request={async () => ((await devices.motion()) ? "allowed" : "denied")}
      />
      <PermissionRow
        capability="camera"
        title="Camera"
        description="Use camera aiming or scan a room code."
        icon="photo"
        supported={media}
        request={() => checkMedia("camera")}
      />
      <PermissionRow
        capability="microphone"
        title="Microphone"
        description="Speak when you join voice chat and unmute."
        icon="microphone"
        supported={media}
        request={() => checkMedia("microphone")}
      />
    </div>
  );
}

/** Offer access from the device screen before a player can enter the lobby. */
export function DevicePermissionEntry(
  props: React.ComponentProps<typeof DevicePermissionSettings>,
) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="secondary device-permission-entry"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        Permissions
      </button>
      <dialog
        className="settings-dialog"
        ref={dialog}
        aria-labelledby={title}
        onClose={() => {
          setOpen(false);
          button.current?.focus();
        }}
      >
        <header>
          <h3 id={title}>Permissions</h3>
          <button
            type="button"
            className="secondary"
            aria-label="Close permissions"
            autoFocus
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        {open && <DevicePermissionSettings {...props} />}
      </dialog>
    </>
  );
}
