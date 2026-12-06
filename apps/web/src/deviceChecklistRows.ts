/** Shared visual states and explanations for the pregame device checklist. */
export type DeviceStatus = {
  label: string;
  ready?: boolean;
  action?: { label: string; run: () => void } | undefined;
};
export type DeviceKey = "motion" | "location" | "camera";
export type DeviceRows = Record<DeviceKey, DeviceStatus>;

export const deviceLabels = {
  sound: "Sound",
  motion: "Motion sensors",
  location: "GPS",
  camera: "Camera",
} as const;

export const deviceHelp = {
  sound: "Plays music, effects, and gopher voices. It doesn’t use your microphone.",
  motion: "Uses your phone’s tilt and compass to aim. Desktops use mouse or touch controls.",
  location:
    "Sets your launch point when the course starts at your location. Preset courses don’t need it.",
  camera: "Optional. Uses the rear camera as your aiming backdrop instead of a panorama.",
} as const;

export function idleLocationRow(usesLocation: boolean): DeviceStatus {
  return { label: usesLocation ? "Ready" : "Not needed", ready: usesLocation };
}

export function motionRow(
  needed: boolean,
  phone: boolean,
  enabled: boolean,
  enable?: () => void,
): DeviceStatus {
  if (!needed) return { label: phone ? "Ready" : "Manual aim", ready: phone };
  return {
    label: enabled ? "Waiting for readings" : "Needed",
    action: enable ? { label: "Set up phone aiming", run: enable } : undefined,
  };
}
