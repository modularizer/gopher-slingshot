/** Shared visual states and explanations for the pregame device checklist. */
export type DeviceStatus = {
  label: string;
  ready?: boolean;
  action?: { label: string; run: () => void } | undefined;
};
export type DeviceKey = "motion" | "location" | "camera";
export type DeviceRows = Record<DeviceKey, DeviceStatus>;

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
