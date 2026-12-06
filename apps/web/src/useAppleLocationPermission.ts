/** Automatically read an already-granted iOS location, but start new prompts from a tap. */
import { useEffect, useState, type RefObject } from "react";

async function readPermission(): Promise<PermissionState | undefined> {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    // Some installed web apps do not report website permission state.
    return undefined;
  }
}

export function useLobbyLocationRequest(
  needed: boolean,
  apple: boolean,
  actions: RefObject<{ location: { locate: () => Promise<void> } }>,
): boolean {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!needed) return;
    if (!apple) {
      void actions.current.location.locate();
      return;
    }
    let canceled = false;
    function check(): void {
      if (document.hidden) return;
      void readPermission().then((permission) => {
        if (canceled) return;
        setBlocked(permission === "denied");
        if (permission === "granted") void actions.current.location.locate();
      });
    }
    document.addEventListener("visibilitychange", check);
    check();
    return () => {
      canceled = true;
      document.removeEventListener("visibilitychange", check);
    };
  }, [apple, needed, actions]);
  return needed && apple && blocked;
}
