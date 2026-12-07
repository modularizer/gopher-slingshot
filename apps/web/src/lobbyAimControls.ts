/** The room chooses its launch origin; each device chooses how it aims. */
import { mobileCameraDevice } from "./lobbyDevicePolicy";

export type AimControls = "drag" | "motion";

export const aimControlChoices = [
  { id: "motion", label: "Point my phone", shortLabel: "Point phone" },
  { id: "drag", label: "Drag the screen", shortLabel: "Drag screen" },
] as const satisfies readonly { id: AimControls; label: string; shortLabel: string }[];

const storageKey = "gopher-aim-controls";

export function defaultAimControls(
  userAgent: string,
  touchPoints: number,
  hasMotion: boolean,
): AimControls {
  return hasMotion && mobileCameraDevice(userAgent, touchPoints) ? "motion" : "drag";
}

export function readAimControls(): AimControls | undefined {
  try {
    const value = localStorage.getItem(storageKey);
    if (value === "drag" || value === "motion") return value;
  } catch {
    // Private browser modes may deny storage.
  }
  return undefined;
}

export function saveAimControls(aim: AimControls): void {
  try {
    localStorage.setItem(storageKey, aim);
  } catch {
    // The current session can still keep the choice.
  }
}
