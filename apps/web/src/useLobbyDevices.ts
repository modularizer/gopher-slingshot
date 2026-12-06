/** Prepare the inputs a room uses before the player joins or starts a match. */
import { useEffect, useRef, useState } from "react";
import { insecureMotionMessage, motionAccess, readOrientation } from "./controls";
import { mobileCameraDevice, needsLobbySetup, setupLabel } from "./lobbyDevicePolicy";
import type { useDeviceAim } from "./useDeviceAim";
import { useDetectedOrigin } from "./useDetectedOrigin";
import { useLobbyCamera } from "./useLobbyCamera";

interface Options {
  lobby: boolean;
  guideOpen: boolean;
  cameraAllowed: boolean;
  usesLocation: boolean;
  personalOrigin: string | undefined;
  chooseOrigin: (id: string) => void;
  aim: Pick<ReturnType<typeof useDeviceAim>, "enable" | "enabled" | "tracking" | "status">;
}

export function useLobbyDevices(options: Options) {
  const { lobby, guideOpen, cameraAllowed, usesLocation, personalOrigin, chooseOrigin, aim } =
    options;
  const mobile = mobileCameraDevice(navigator.userAgent, navigator.maxTouchPoints);
  const access = motionAccess();
  const phone = mobile && access === "ready";
  const active = lobby && !guideOpen;
  const camera = useLobbyCamera(cameraAllowed && usesLocation && phone);
  const location = useDetectedOrigin(chooseOrigin);
  const needsPhone = phone && !aim.tracking;
  const needsLocation = locationNeeded(usesLocation, location.located, mobile, personalOrigin);
  const actions = useRef({ aim, location, camera });
  actions.current = { aim, location, camera };
  const showMotionAction = useMotionSetup(
    active && needsPhone,
    requiresMotionGesture(phone),
    aim.enabled,
    actions,
  );
  const locationFailed = active && needsLocation && location.failed;
  usePermissionRequests(
    active,
    needsLocation,
    cameraReady(usesLocation, location.located, aim.tracking),
    actions,
  );
  useLocationWarmup(active && usesLocation, personalOrigin);
  return {
    camera: camera.camera,
    mobile,
    motionReady: !needsPhone,
    locationReady: location.located,
    blocked: needsLobbySetup(mobile, lobby, guideOpen, needsPhone, needsLocation),
    label: setupLabel(showMotionAction, locationFailed),
    locationFailed,
    status: locationMessage(active, needsLocation, mobile, locationFailed, location.status),
    motionStatus: motionMessage(active, { aim, access, needsPhone, showMotionAction }),
    prepare: (): void => {
      if (!active) return;
      if (showMotionAction) void aim.enable();
      if (needsLocation) void location.locate();
    },
  };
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

function cameraReady(usesLocation: boolean, located: boolean, tracking: boolean) {
  return usesLocation && located && tracking;
}

function locationMessage(
  active: boolean,
  needed: boolean,
  mobile: boolean,
  failed: boolean,
  status: string,
): string {
  if (!active || !needed) return "";
  return mobile && failed
    ? "No location yet. Allow location in your browser, then try again."
    : status;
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

function usePermissionRequests(
  active: boolean,
  needsLocation: boolean,
  cameraReady: boolean,
  actions: React.RefObject<{
    location: ReturnType<typeof useDetectedOrigin>;
    camera: ReturnType<typeof useLobbyCamera>;
  }>,
): void {
  useEffect(() => {
    if (active && needsLocation) void actions.current.location.locate();
  }, [active, needsLocation, actions]);
  useEffect(() => {
    if (active && cameraReady) void actions.current.camera.request();
  }, [active, cameraReady, actions]);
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
