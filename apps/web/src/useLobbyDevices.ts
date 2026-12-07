/** Prepare the inputs a room uses before the player joins or starts a match. */
import { useEffect, useRef, useState } from "react";
import { insecureMotionMessage, motionAccess, readOrientation } from "./controls";
import { cameraSetupWindow, mobileCameraDevice, needsLobbySetup } from "./lobbyDevicePolicy";
import { locationPermissionHelp } from "./locationPermissionHelp";
import type { useDeviceAim } from "./useDeviceAim";
import { usePermissionStatus, type Status } from "./permissionStatus";
import { useDetectedOrigin } from "./useDetectedOrigin";
import { useLobbyCamera } from "./useLobbyCamera";
import { motionRow, idleLocationRow, type DeviceStatus } from "./deviceChecklistRows";

interface Options {
  lobby: boolean;
  guideOpen: boolean;
  cameraAllowed: boolean;
  resumeCamera: boolean;
  usesLocation: boolean;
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
  const phone = mobile && access === "ready";
  const active = lobby && !guideOpen;
  const location = useLocationSetup(options, active, mobile, ua);
  const motion = useMotionChecklist(aim, active, phone, access, !options.usesLocation);
  const cameraEligible = options.cameraAllowed && options.usesLocation && phone;
  const camera = useLobbyCamera(
    cameraEligible,
    cameraSetupWindow(guideOpen, lobby, options.resumeCamera),
  );
  const cameraPermission = usePermissionStatus("camera", active && cameraEligible);
  return {
    camera: camera.camera,
    mobile,
    active,
    rows: {
      location: location.row,
      motion: motion.row,
      camera: cameraRow(camera, cameraPermission, cameraEligible, active),
    },
    requiredReady: !location.needed && !motion.needed,
    motionReady: !motion.needed,
    locationReady: location.located,
    blocked: needsLobbySetup(mobile, lobby, guideOpen, motion.needed, location.needed),
    locationFailed: location.failed,
    status: location.message,
    motionStatus: motion.message,
    useManualAim: motion.manualFallback,
    locationHelp: location.help,
  };
}

function cameraRow(
  camera: ReturnType<typeof useLobbyCamera>,
  permission: Status,
  eligible: boolean,
  active: boolean,
): DeviceStatus {
  if (!eligible) return { label: "Not needed" };
  const media = Reflect.get(navigator, "mediaDevices") as MediaDevices | undefined;
  if (!media) return { label: "Unavailable" };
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

function useLocationSetup(options: Options, active: boolean, mobile: boolean, ua: string) {
  const { usesLocation, personalOrigin, chooseOrigin } = options;
  const location = useDetectedOrigin(chooseOrigin);
  const needed = usesLocation && !location.located && (mobile || !personalOrigin);
  const permission = usePermissionStatus("geolocation", active && needed);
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
    needed,
    failed,
    located: location.located,
    row: needed ? locationRow(location, failed || denied, active) : idleLocationRow(usesLocation),
    message: locationStatus(needed, location.status, mobile && failed, denied),
    help: getLocationHelp(failed, denied, ua, mobile),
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

function getLocationHelp(failed: boolean, blocked: boolean, ua: string, mobile: boolean) {
  if (!failed && !blocked) return undefined;
  const installed =
    matchMedia("(display-mode: standalone)").matches ||
    Reflect.get(navigator, "standalone") === true;
  return locationPermissionHelp(ua, mobile, installed);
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
    return aim.status.startsWith("Motion")
      ? "Allow motion in your browser settings, then try again."
      : "";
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
    function existingPermission(event: DeviceOrientationEvent): void {
      if (!readOrientation(event)) return;
      window.removeEventListener("deviceorientation", existingPermission);
      void actions.current.aim.enable(true);
    }
    window.addEventListener("deviceorientation", existingPermission);
    return () => {
      window.removeEventListener("deviceorientation", existingPermission);
    };
  }, [active, gesture, enabled, actions]);
  return active && waitingLongEnough;
}
