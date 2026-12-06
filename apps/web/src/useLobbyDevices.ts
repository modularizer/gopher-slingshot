/** Prepare the inputs a room uses before the player joins or starts a match. */
import { useEffect, useRef, useState } from "react";
import { insecureMotionMessage, motionAccess, readOrientation } from "./controls";
import {
  cameraSetupWindow,
  mobileCameraDevice,
  needsLobbySetup,
  setupLabel,
} from "./lobbyDevicePolicy";
import {
  appleLocationDevice,
  locationPermissionHelp,
  usesGoogleAppLocation,
} from "./locationPermissionHelp";
import type { useDeviceAim } from "./useDeviceAim";
import { useLobbyLocationRequest } from "./useAppleLocationPermission";
import { useDetectedOrigin } from "./useDetectedOrigin";
import { useLobbyCamera } from "./useLobbyCamera";

interface Options {
  lobby: boolean;
  guideOpen: boolean;
  cameraAllowed: boolean;
  resumeCamera: boolean;
  usesLocation: boolean;
  personalOrigin: string | undefined;
  chooseOrigin: (id: string) => void;
  aim: Pick<ReturnType<typeof useDeviceAim>, "enable" | "enabled" | "tracking" | "status">;
}

export function useLobbyDevices(options: Options) {
  const { lobby, guideOpen, usesLocation, personalOrigin, chooseOrigin, aim } = options;
  const ua = navigator.userAgent;
  const mobile = mobileCameraDevice(ua, navigator.maxTouchPoints);
  const apple = appleLocationDevice(mobile, ua);
  const access = motionAccess();
  const phone = mobile && access === "ready";
  const active = lobby && !guideOpen;
  const location = useDetectedOrigin(chooseOrigin, usesGoogleAppLocation(ua, mobile));
  const gesture = requiresMotionGesture(phone);
  const camera = useSetupCamera(options, phone, location.located, gesture);
  const needsPhone = phone && !aim.tracking;
  const needsLocation = locationNeeded(usesLocation, location.located, mobile, personalOrigin);
  const actions = useRef({ aim, location });
  actions.current = { aim, location };
  const motionAction = useMotionSetup(active && needsPhone, gesture, aim.enabled, actions);
  const permissionBlocked = useLobbyLocationRequest(active && needsLocation, apple, actions);
  useLocationWarmup(active && usesLocation, personalOrigin);
  const prompts = setupPrompts({
    active,
    mobile,
    needsLocation,
    needsPhone,
    motionAction,
    apple,
    permissionBlocked,
    aim,
    access,
    location,
  });
  return {
    camera,
    mobile,
    motionReady: !needsPhone,
    locationReady: location.located,
    blocked: needsLobbySetup(mobile, lobby, guideOpen, needsPhone, needsLocation),
    ...prompts,
    locationHelp: getLocationHelp(prompts.locationFailed, permissionBlocked, ua, mobile),
  };
}

function setupPrompts({
  active,
  mobile,
  needsLocation,
  needsPhone,
  motionAction,
  apple,
  permissionBlocked,
  aim,
  access,
  location,
}: {
  active: boolean;
  mobile: boolean;
  needsLocation: boolean;
  needsPhone: boolean;
  motionAction: boolean;
  apple: boolean;
  permissionBlocked: boolean;
  aim: Options["aim"];
  access: ReturnType<typeof motionAccess>;
  location: ReturnType<typeof useDetectedOrigin>;
}) {
  // A location retry and Apple's motion request must never share one gesture.
  const showMotionAction = motionAction && !needsLocation;
  const locationRequired = active && needsLocation;
  const locationFailed = locationRequired && location.failed;
  const locationAction = locationButton(locationRequired, apple, mobile, location);
  return {
    label: locationAction ?? setupLabel(showMotionAction, false),
    locationFailed,
    status: locationMessage(locationRequired, mobile, location, permissionBlocked),
    motionStatus: motionMessage(active && !needsLocation, {
      aim,
      access,
      needsPhone,
      showMotionAction,
    }),
    prepare: setupAction(active, Boolean(locationAction), showMotionAction, location, aim),
  };
}

function getLocationHelp(failed: boolean, blocked: boolean, ua: string, mobile: boolean) {
  if (!failed && !blocked) return undefined;
  const installed =
    matchMedia("(display-mode: standalone)").matches ||
    Reflect.get(navigator, "standalone") === true;
  return locationPermissionHelp(ua, mobile, installed);
}

function locationButton(
  needed: boolean,
  apple: boolean,
  mobile: boolean,
  location: ReturnType<typeof useDetectedOrigin>,
): string | undefined {
  if (!needed || location.locating) return;
  if (location.failed) return mobile ? "Try location again" : "Use my location";
  return apple ? "Allow location" : undefined;
}

function setupAction(
  active: boolean,
  locationAction: boolean,
  showMotionAction: boolean,
  location: ReturnType<typeof useDetectedOrigin>,
  aim: Options["aim"],
): () => void {
  return () => {
    if (!active) return;
    if (locationAction) void location.locate();
    else if (showMotionAction) void aim.enable();
  };
}

function useSetupCamera(options: Options, phone: boolean, located: boolean, gesture: boolean) {
  const { cameraAllowed, usesLocation, guideOpen, resumeCamera, lobby, aim } = options;
  const setupComplete = located && (!gesture || aim.tracking);
  return useLobbyCamera(
    cameraAllowed && usesLocation && phone,
    cameraSetupWindow(guideOpen, lobby, setupComplete, resumeCamera),
  );
}

function requiresMotionGesture(phone: boolean): boolean {
  return phone && typeof Reflect.get(DeviceOrientationEvent, "requestPermission") === "function";
}

function locationNeeded(
  usesLocation: boolean,
  located: boolean,
  mobile: boolean,
  origin: string | undefined,
) {
  return usesLocation && !located && (mobile || !origin);
}

function locationMessage(
  needed: boolean,
  mobile: boolean,
  location: ReturnType<typeof useDetectedOrigin>,
  permissionBlocked: boolean,
): string {
  if (!needed) return "";
  if (location.locating) return location.status;
  if (mobile && location.failed) return locationRetryMessage(location.status);
  if (permissionBlocked) return "Location is blocked.";
  return location.status;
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
