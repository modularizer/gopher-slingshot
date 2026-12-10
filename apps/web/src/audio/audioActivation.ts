/** Let the browser authorize audio without delaying a real user gesture. */
export function installedPlayback(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (globalThis.navigator as (Navigator & { standalone?: boolean }) | undefined)?.standalone ===
      true
  );
}

export function audioResumer(ready: () => void) {
  let pending: Promise<void> | undefined;
  let gestureResume: Promise<void> | undefined;
  function resume(context: AudioContext, gesture = false): void {
    if (context.state === "running") {
      ready();
      return;
    }
    if (pending && !gesture) return;
    // A policy-blocked resume may remain pending. Retry inside the next real gesture.
    const attempt = context
      .resume()
      .then(ready)
      .catch(() => undefined);
    pending = attempt;
    if (gesture) gestureResume = attempt;
    void attempt.finally(() => {
      if (pending === attempt) pending = undefined;
      if (gestureResume === attempt) gestureResume = undefined;
    });
  }
  return Object.assign(resume, { pendingGesture: () => gestureResume });
}

export function onAudioGesture(unlock: () => void): () => void {
  function receive(event: Event): void {
    // Let the speaker button decide whether this tap enables audio or mutes it.
    if (
      !event.isTrusted ||
      (event.target instanceof Element && event.target.closest("[data-scene-audio-toggle]"))
    )
      return;
    unlock();
  }
  const inputs = ["pointerup", "keydown", "click"] as const;
  for (const input of inputs) window.addEventListener(input, receive, true);
  return () => {
    for (const input of inputs) window.removeEventListener(input, receive, true);
  };
}
