/** Local-only tilt control. It does not read heading, change the shot or send sensor data. */
import { useEffect, useRef, useState } from "react";
import {
  displayAngle,
  projectCameraAxis,
  projectOrientation,
  requestOrientation,
  type OrientationReading,
} from "../controls";
import { launchViewElevation, launchViewRoll } from "./launchViewGeometry";

export interface RearView {
  /** Headings relative to the top-edge aim on the same sensor sample. */
  forward: OrientationReading;
  up: OrientationReading;
}

export function rearView(event: DeviceOrientationEvent, screenAngle: number): RearView | undefined {
  const aim = projectOrientation(event, 0);
  const forward = projectCameraAxis(event);
  const up = projectOrientation(event, screenAngle);
  if (!aim || !forward || !up) return undefined;
  return {
    forward: { heading: forward.heading - aim.heading, elevation: forward.elevation },
    up: { heading: up.heading - aim.heading, elevation: up.elevation },
  };
}

export interface LaunchViewing {
  elevation: number;
  swapped: boolean;
  roll: number;
  rear?: RearView | undefined;
}

interface Tilt {
  elevation: number;
  roll: number;
  rear?: RearView | undefined;
}

// Carry the last local sample from aiming to replay, even if the phone stays still.
let latestTilt: Tilt | undefined;

export function useLaunchView() {
  const input = useRef<LaunchViewing>({
    elevation: 0,
    swapped: false,
    roll: 0,
    ...latestTilt,
  });
  const automatic = useRef(true);
  const lastTilt = useRef<Tilt | undefined>(latestTilt);
  const [status, setStatus] = useState("");
  const [hasTilt, setHasTilt] = useState(latestTilt !== undefined);
  const [manual, setManual] = useState(false);
  const [canEnable, setCanEnable] = useState(false);

  useEffect(() => {
    if (typeof DeviceOrientationEvent === "undefined") return;
    setCanEnable(window.matchMedia("(any-pointer: coarse)").matches);
    function read(event: DeviceOrientationEvent): void {
      const elevation = launchViewElevation(event.beta, event.gamma);
      if (elevation === undefined) return;
      if (lastTilt.current === undefined) {
        setHasTilt(true);
        setStatus("");
      }
      const screen = displayAngle();
      lastTilt.current = {
        elevation,
        roll: launchViewRoll(event.beta ?? 0, event.gamma ?? 0, screen),
        rear: rearView(event, screen),
      };
      latestTilt = lastTilt.current;
      if (automatic.current) Object.assign(input.current, lastTilt.current);
      else input.current.rear = lastTilt.current.rear;
    }
    window.addEventListener("deviceorientation", read);
    window.addEventListener("deviceorientationabsolute", read);
    return () => {
      window.removeEventListener("deviceorientation", read);
      window.removeEventListener("deviceorientationabsolute", read);
    };
  }, []);

  function swap(): void {
    input.current.swapped = !input.current.swapped;
    automatic.current = false;
    setManual(true);
  }

  async function enable(): Promise<void> {
    try {
      if (!(await requestOrientation())) {
        setStatus("Tilt permission denied. Tap the inset to swap views.");
        return;
      }
      automatic.current = true;
      setManual(false);
      input.current.swapped = false;
      if (lastTilt.current === undefined) {
        setStatus("Waiting for tilt. Move your phone, or tap the inset to swap.");
      } else {
        Object.assign(input.current, lastTilt.current);
        setStatus("");
      }
    } catch {
      setStatus("Tilt unavailable. Tap the inset to swap views.");
    }
  }
  return { input, status, hasTilt, manual, canEnable, swap, enable };
}
