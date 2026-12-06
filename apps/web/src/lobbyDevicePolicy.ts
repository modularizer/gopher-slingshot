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

export function setupLabel(phone: boolean, location: boolean): string | undefined {
  if (phone && location) return "Set up phone and location";
  if (phone) return "Set up phone aiming";
  return location ? "Use my location" : undefined;
}

/** The lobby may open the camera after locating; a resumed own-origin aim can reopen it. */
export function cameraSetupWindow(
  guideOpen: boolean,
  lobby: boolean,
  located: boolean,
  resumingOwnAim: boolean,
): boolean {
  return !guideOpen && ((lobby && located) || resumingOwnAim);
}
