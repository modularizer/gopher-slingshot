/** Only bind the optional wardrobe shake input while the visible room allows sensors. */
import { mountHandheldMotion, turntableShake } from "../onboarding/handheldMotion";

export function turntableHandheld(host: HTMLElement, wake: () => void, active: boolean) {
  let motion: ReturnType<typeof mountHandheldMotion> | undefined;
  function sync(enabled: boolean): void {
    if (enabled) motion ??= mountHandheldMotion(host, wake, false, turntableShake);
    else {
      motion?.dispose();
      motion = undefined;
    }
  }
  sync(active);
  return {
    sync,
    frame(now: number) {
      return motion?.frame(now);
    },
  };
}
