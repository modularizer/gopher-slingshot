/** Permission gates apply only to games with device-dependent launch origins. */
export function usesDeviceOrigin(originSet: string): boolean {
  return originSet === "me" || originSet === "each";
}

export function mobileCameraDevice(userAgent: string, touchPoints: number): boolean {
  return (
    touchPoints > 0 &&
    (/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
      (/Macintosh/i.test(userAgent) && touchPoints > 1))
  );
}

export function needsLobbySetup(
  mobile: boolean,
  lobby: boolean,
  guideOpen: boolean,
  needsPhone: boolean,
  needsLocation: boolean,
): boolean {
  return mobile && lobby && (guideOpen || needsPhone || needsLocation);
}

/** A camera is optional in setup and may resume on an own-origin round. */
export function cameraSetupWindow(
  guideOpen: boolean,
  lobby: boolean,
  resumingOwnAim: boolean,
): boolean {
  return !guideOpen && (lobby || resumingOwnAim);
}
