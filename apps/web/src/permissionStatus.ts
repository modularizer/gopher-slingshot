/** Inspect browser permissions without triggering native prompts. */
import { useEffect, useState } from "react";

export type Status = PermissionState | "unknown";
type DevicePermission = PermissionName | "gyroscope";

export async function queryPermission(
  name: DevicePermission,
): Promise<PermissionStatus | undefined> {
  try {
    return await navigator.permissions.query({ name: name as PermissionName });
  } catch {
    return undefined;
  }
}

export function usePermissionStatus(name: DevicePermission, active: boolean): Status {
  const [state, setState] = useState<Status>("unknown");
  useEffect(() => {
    if (!active) return;
    let alive = true;
    let current: PermissionStatus | undefined;
    let generation = 0;
    function sync(): void {
      if (alive) setState(current?.state ?? "unknown");
    }
    function check(): void {
      if (document.hidden) return;
      const ticket = ++generation;
      void queryPermission(name).then((status) => {
        if (!alive || ticket !== generation) return;
        current?.removeEventListener("change", sync);
        current = status;
        current?.addEventListener("change", sync);
        sync();
      });
    }
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    check();
    return () => {
      alive = false;
      current?.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
    };
  }, [name, active]);
  return active ? state : "unknown";
}
