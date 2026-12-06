/** Read-only browser status; checking permissions never asks for permission or reads location. */
const permissionNames = ["geolocation", "camera", "accelerometer", "gyroscope"] as const;
type CheckedPermission = (typeof permissionNames)[number];

export const permissionLabels: Record<CheckedPermission, string> = {
  geolocation: "Location",
  camera: "Camera",
  accelerometer: "Accelerometer",
  gyroscope: "Gyroscope",
};

async function permissionState(name: CheckedPermission, nav: Navigator): Promise<string> {
  try {
    const result = await nav.permissions.query({ name: name as PermissionName });
    if (result.state === "granted") return "Granted";
    if (result.state === "denied") return "Denied";
    return "Not yet decided";
  } catch {
    // Some browsers expose an API but don't let scripts query individual permissions.
  }
  return "Not reported by browser";
}

export async function readPermissions(nav: Navigator) {
  return Promise.all(
    permissionNames.map(async (key) => ({
      label: permissionLabels[key],
      value: await permissionState(key, nav),
    })),
  );
}

interface ConnectionEstimates {
  effectiveType?: string;
  rtt?: number;
  downlink?: number;
}

function formatEstimate(value: number | undefined, unit: string): string {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? `${value.toString()} ${unit}`
    : "Not reported by browser";
}

export function readBrowserNetwork(nav: Navigator) {
  const connection = (nav as Navigator & { connection?: ConnectionEstimates }).connection;
  const type = connection?.effectiveType;
  return [
    { label: "Browser connection", value: nav.onLine ? "Online" : "Offline" },
    {
      label: "Estimated connection type",
      value: ["slow-2g", "2g", "3g", "4g"].includes(type ?? "") ? type : undefined,
    },
    { label: "Estimated RTT", value: formatEstimate(connection?.rtt, "ms") },
    { label: "Estimated downlink", value: formatEstimate(connection?.downlink, "Mbps") },
    { label: "Upload", value: "Not tested (no test server)" },
  ];
}
