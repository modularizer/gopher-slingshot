/** Prepare the inputs a room uses before the player joins or starts a match. */
import { useEffect, useRef, useState } from "react";
import { insecureMotionMessage, motionAccess, requestOrientation } from "./controls";
import { listenPhoneMotion } from "./phoneMotionStream";
import { cameraSetupWindow, mobileCameraDevice, needsLobbySetup } from "./lobbyDevicePolicy";
import { useMotionReadTiming, useSetupTiming } from "./telemetry/useSetupTiming";
import { notePrivateFailure } from "./telemetry/privateHistory";
import type { PermissionIssue } from "./devicePermissionRecovery";
import type { useDeviceAim } from "./useDeviceAim";
import { usePermissionStatus, type Status } from "./permissionStatus";
import { useDetectedOrigin } from "./useDetectedOrigin";
import { validOriginId } from "./launchOrigins";
import { useLobbyCamera } from "./useLobbyCamera";
import { motionRow, idleLocationRow, type DeviceStatus } from "./deviceChecklistRows";

interface Options {
  lobby: boolean;
  guideOpen: boolean;
  cameraAllowed: boolean;
  resumeCamera: boolean;
  usesLocation: boolean;
  usesMotion: boolean;
  personalOrigin: string | undefined;
  chooseOrigin: (id: string) => void;
  aim: Pick<
    ReturnType<typeof useDeviceAim>,
    "enable" | "enabled" | "tracking" | "status" | "manual" | "disable"
  >;
}

export function useLobbyDevices(options: Options) {
  const { lobby, guideOpen, aim } = options;
  const ua = navigator.userAgent;
  const mobile = mobileCameraDevice(ua, navigator.maxTouchPoints);
  const access = motionAccess();
  const phone = options.usesMotion && mobile && access === "ready";
  const active = lobby && !guideOpen;
  const location = useLocationSetup(options, active, mobile);
  const motion = useMotionChecklist(aim, active && options.usesMotion, phone, access, false);
  const cameraEligible = options.cameraAllowed && options.usesLocation && phone;
  const camera = useLobbyCamera(
    cameraEligible,
    cameraSetupWindow(guideOpen, lobby, options.resumeCamera),
  );
  const cameraPermission = usePermissionStatus("camera", active && cameraEligible);
  const requiredReady = setupReady(location.needed, motion.needed);
  useSetupTiming(
    active && setupRelevant(options.usesLocation, phone),
    requiredReady,
    everythingReady(requiredReady, cameraEligible, camera.camera.stream),
    aim.manual,
  );
  return {
    camera: camera.camera,
    mobile,
    active,
    rows: {
      location: location.row,
      motion: motion.row,
      camera: cameraRow(camera, cameraPermission, cameraEligible, active),
    },
    permissions: permissionActions(options, location),
    requiredReady,
    motionReady: !motion.needed,
    locationReady: location.ready,
    usePresetOrigin: location.usePreset,
    cancelLocation: location.cancel,
    blocked: needsLobbySetup(mobile, lobby, guideOpen, motion.needed, location.needed),
    locationFailed: location.failed,
    status: location.message,
    motionStatus: motion.message,
    useManualAim: motion.manualFallback,
    locationHelp: location.issue,
    motionHelp: motionIssue(motion.message),
    cameraHelp: cameraHelp(camera, cameraPermission, active && cameraEligible),
  };
}

function permissionActions(options: Options, location: ReturnType<typeof useLocationSetup>) {
  return {
    location: location.needed ? location.request : undefined,
    locationReady: location.located,
    motion: () => (options.usesMotion ? options.aim.enable() : requestOrientation()),
    motionReady: options.aim.tracking,
  };
}

function setupReady(locationNeeded: boolean, motionNeeded: boolean): boolean {
  return !locationNeeded && !motionNeeded;
}
function setupRelevant(locates: boolean, phone: boolean): boolean {
  return locates || phone;
}
function everythingReady(
  required: boolean,
  cameraEligible: boolean,
  stream: MediaStream | undefined,
): boolean {
  return required && (!cameraEligible || Boolean(stream));
}

function cameraHelp(
  camera: ReturnType<typeof useLobbyCamera>,
  permission: Status,
  relevant: boolean,
): PermissionIssue | undefined {
  if (!relevant || camera.camera.stream || camera.status === "opening") return undefined;
  if (camera.issue) return camera.issue;
  if (permission === "denied") return "denied";
  if (!hasCameraAPI()) return "unsupported";
  return undefined;
}

function cameraRow(
  camera: ReturnType<typeof useLobbyCamera>,
  permission: Status,
  eligible: boolean,
  active: boolean,
): DeviceStatus {
  if (!eligible) return { label: "Not needed" };
  if (!hasCameraAPI()) return { label: "Unavailable" };
  if (camera.camera.stream) return { label: "Ready", ready: true };
  if (camera.status === "opening") return { label: "Opening…" };
  const failed = camera.status === "unavailable";
  return {
    label: failed || permission === "denied" ? "Unavailable" : "Optional",
    action: active
      ? { label: failed ? "Retry camera" : "Enable camera", run: camera.enable }
      : undefined,
  };
}

function hasCameraAPI(): boolean {
  const media = Reflect.get(navigator, "mediaDevices") as MediaDevices | undefined;
  return typeof media?.getUserMedia === "function";
}

function presetOriginAction(
  active: boolean,
  needed: boolean,
  cancel: () => void,
  choose: (id: string) => void,
): (() => void) | undefined {
  if (!active || !needed) return;
  return () => {
    cancel();
    choose("sf");
  };
}

function useLocationSetup(options: Options, active: boolean, mobile: boolean) {
  const { usesLocation, personalOrigin, chooseOrigin } = options;
  const ready = validOriginId(personalOrigin);
  const needed = usesLocation && !ready;
  const location = useDetectedOrigin(chooseOrigin, active && needed);
  const usePreset = presetOriginAction(active, needed, location.cancel, chooseOrigin);
  const permission = usePermissionStatus("geolocation", active && needed);
  useEffect(() => {
    if (!active || !needed) return;
    notePrivateFailure(`permission.location.state-${permission}`);
  }, [active, needed, permission]);
  const latest = useRef(location);
  latest.current = location;
  useEffect(() => {
    // Reuse an established grant, but unasked permissions require their own tap.
    if (permission === "granted") void latest.current.locate();
  }, [permission]);
  useLocationWarmup(active && usesLocation, personalOrigin);
  const failed = needed && location.failed;
  const denied = permission === "denied";
  return {
    request: location.locate,
    cancel: location.cancel,
    usePreset,
    ready,
    needed,
    failed,
    located: location.located,
    row: needed ? locationRow(location, failed || denied, active) : idleLocationRow(usesLocation),
    message: locationStatus(needed, location.status, mobile && failed, denied),
    issue: locationIssue(location.status, failed, needed && denied),
  };
}

function locationRow(
  location: ReturnType<typeof useDetectedOrigin>,
  problem: boolean,
  active: boolean,
): DeviceStatus {
  if (location.locating) return { label: "Checking…" };
  return {
    label: problem ? "Needs attention" : "Needed",
    action: active
      ? {
          label: location.failed ? "Try location again" : "Allow location",
          run: () => void location.locate(),
        }
      : undefined,
  };
}

function locationStatus(needed: boolean, status: string, failed: boolean, denied: boolean): string {
  if (!needed) return "";
  if (status) return failed ? locationRetryMessage(status) : status;
  return denied ? "Location is blocked." : "";
}

function needsMotion(aim: Options["aim"], phone: boolean, manualAllowed: boolean): boolean {
  return phone && !aim.tracking && !(manualAllowed && aim.manual);
}

function useMotionChecklist(
  aim: Options["aim"],
  active: boolean,
  phone: boolean,
  access: ReturnType<typeof motionAccess>,
  manualAllowed: boolean,
) {
  const needed = needsMotion(aim, phone, manualAllowed);
  const gesture =
    phone && typeof Reflect.get(DeviceOrientationEvent, "requestPermission") === "function";
  const actions = useRef({ aim });
  actions.current = { aim };
  const retry = useMotionSetup(active && needed, gesture, aim.enabled, actions);
  const action = retry || (active && gesture && !aim.enabled);
  const row = motionRow(
    needed,
    phone && !aim.manual,
    aim.enabled,
    action ? () => void aim.enable() : undefined,
  );
  const message = motionMessage(active, {
    aim,
    access,
    needsPhone: needed,
    showMotionAction: retry,
  });
  const noReading = message.startsWith("No motion reading");
  useMotionReadTiming(active && aim.enabled, aim.tracking, noReading);
  useEffect(() => {
    if (noReading) notePrivateFailure("permission.motion.timeout");
  }, [noReading]);
  return {
    row,
    needed,
    message,
    manualFallback: presetManualFallback(manualAllowed, message) ? aim.disable : undefined,
  };
}

/** A preset course can use manual aiming if the browser cannot deliver motion data. */
function presetManualFallback(allowed: boolean, message: string): boolean {
  return allowed && /^(Allow motion|No motion reading)/.test(message);
}

function locationIssue(
  status: string,
  failed: boolean,
  blocked: boolean,
): PermissionIssue | undefined {
  if (blocked || (failed && status.startsWith("Location permission denied"))) return "denied";
  if (!failed) return undefined;
  if (status.startsWith("This browser cannot")) return "unsupported";
  if (status.startsWith("Location didn’t come through")) return "no-response";
  return "no-reading";
}

function motionIssue(message: string): PermissionIssue | undefined {
  if (message.startsWith("Allow motion")) return "denied";
  if (message.startsWith("No motion reading")) return "no-reading";
  return undefined;
}

function locationRetryMessage(status: string): string {
  if (status.startsWith("Location permission denied")) return "The browser denied location access.";
  if (status.startsWith("Location didn’t come through"))
    return "The browser didn’t answer the location request.";
  if (status.startsWith("No location fix")) return "The browser couldn’t get a location fix.";
  return "Location is unavailable.";
}

function motionMessage(
  active: boolean,
  {
    aim,
    access,
    needsPhone,
    showMotionAction,
  }: {
    aim: Options["aim"];
    access: ReturnType<typeof motionAccess>;
    needsPhone: boolean;
    showMotionAction: boolean;
  },
): string {
  if (!active) return "";
  if (access === "insecure") return insecureMotionMessage;
  if (!needsPhone) return "";
  if (!aim.enabled)
    return aim.status.startsWith("Motion") ? "Allow motion to aim with your phone." : "";
  return showMotionAction
    ? "No motion reading yet. Move your phone, or check that motion access is allowed."
    : aim.status;
}

function useLocationWarmup(active: boolean, personalOrigin: string | undefined): void {
  useEffect(() => {
    if (!active || !personalOrigin?.startsWith("geo:gps:")) return;
    let canceled = false;
    void import("./lobbyLocationImagery").then(
      ({ warmLobbyLocation }) => {
        if (!canceled) warmLobbyLocation(personalOrigin);
      },
      (error: unknown) => {
        console.debug("Lobby imagery preload unavailable.", error);
      },
    );
    return () => {
      canceled = true;
    };
  }, [active, personalOrigin]);
}

function useMotionSetup(
  active: boolean,
  gesture: boolean,
  enabled: boolean,
  actions: React.RefObject<{ aim: Options["aim"] }>,
): boolean {
  const [waitingLongEnough, setWaitingLongEnough] = useState(false);
  useEffect(() => {
    setWaitingLongEnough(false);
    if (!active) return;
    const timer = window.setTimeout(
      () => {
        setWaitingLongEnough(true);
      },
      enabled ? 4_000 : 350,
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [active, enabled]);

  useEffect(() => {
    if (!active || enabled) return;
    if (!gesture) {
      void actions.current.aim.enable();
      return;
    }
    // Safari cannot prompt on page load. If readings are already flowing, no prompt is needed.
    const stop = listenPhoneMotion(() => {
      stop();
      void actions.current.aim.enable(true);
    });
    return stop;
  }, [active, gesture, enabled, actions]);
  return active && waitingLongEnough;
}
