/** One lobby gesture prepares the eligible device inputs and their fallback scenery. */
import { useEffect, useRef } from "react";
import { motionAccess, readOrientation } from "./controls";
import { gameOf } from "./games";
import { mobileCameraDevice, usesDeviceOrigin } from "./lobbyDevicePolicy";
import type { RoomState } from "./room";
import type { RoomView } from "./roomView";
import { useDetectedOrigin } from "./useDetectedOrigin";
import { useLobbyCamera } from "./useLobbyCamera";

export function useLobbyDevices(
  state: RoomState | null,
  view: RoomView | null,
  personalOrigin: string | undefined,
  chooseOrigin: (id: string) => void,
  enableMotion: () => Promise<boolean>,
) {
  const { usesLocation, inLobby, canUseSensors, cameraEligible } = eligibility(state, view);
  const camera = useLobbyCamera(cameraEligible);
  const location = useDetectedOrigin(chooseOrigin);
  const canRequestCamera = useRef(false);
  canRequestCamera.current = inLobby && cameraEligible;

  useEffect(() => {
    if (!inLobby || !usesLocation || !personalOrigin?.startsWith("geo:gps:")) return;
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
  }, [inLobby, usesLocation, personalOrigin]);

  function prepare(): void {
    if (!inLobby) return;
    // Start the sensor permission under the button's user activation, before awaiting anything.
    if (canUseSensors) void prepareMotion();
    if (usesLocation && !personalOrigin?.startsWith("geo:gps:")) void location.locate();
  }

  async function prepareMotion(): Promise<void> {
    if (!(await enableMotion()) || !usesLocation) return;
    if ((await waitForMotion()) && canRequestCamera.current) void camera.request();
  }

  const label = inLobby
    ? setupLabel(canUseSensors, usesLocation, personalOrigin, location.denied)
    : undefined;
  return {
    camera: camera.camera,
    label,
    disabled: label === deniedLabel,
    status: usesLocation ? location.status : "",
    prepare,
  };
}

function eligibility(state: RoomState | null, view: RoomView | null) {
  const playerCanAim = view?.me?.spectator === false;
  const usesLocation = state ? usesDeviceOrigin(gameOf(state).origins) : false;
  const phase = state?.phase;
  const inLobby = phase === "lobby" && playerCanAim;
  const canUseSensors =
    mobileCameraDevice(navigator.userAgent, navigator.maxTouchPoints) && motionAccess() === "ready";
  const cameraEligible = playerCanAim && usesLocation && canUseSensors && phase !== "complete";
  return { usesLocation, inLobby, canUseSensors, cameraEligible };
}

const deniedLabel = "Location denied";

function setupLabel(
  phone: boolean,
  location: boolean,
  origin: string | undefined,
  denied: boolean,
) {
  if (phone && location && !denied) return "Set up phone and location";
  if (phone) return "Set up phone aiming";
  if (!location || origin?.startsWith("geo:gps:")) return undefined;
  return denied ? deniedLabel : "Use my location";
}

// An exposed browser API doesn't guarantee the device actually has accessible sensors.
function waitForMotion(): Promise<boolean> {
  return new Promise((resolve) => {
    const type =
      "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    const timeout = window.setTimeout(() => {
      finish(false);
    }, 3_000);
    window.addEventListener(type, onReading);
    function onReading(event: DeviceOrientationEvent): void {
      if (readOrientation(event)) finish(true);
    }
    function finish(valid: boolean): void {
      window.clearTimeout(timeout);
      window.removeEventListener(type, onReading);
      resolve(valid);
    }
  });
}
